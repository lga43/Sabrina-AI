import { describe, expect, it, vi } from 'vitest';
// Sabrina port: basePriceConfig.json is a bundled import, so mock the module instead of fs.
vi.mock('../basePriceConfig.json', () => ({ default: { buyout: 70.15, venture: 62.35 } }));

import {
  calculateMedianPrice,
  extractPricingInputs,
  formatPricingToolContext,
  shouldRunPricingCalculator,
} from '../pricingCalculator.mjs';

describe('FundsXP median secondary price calculator', () => {
  it('calculates the best buyout profile with no structural discounts', () => {
    const result = calculateMedianPrice({
      strategy: 'buyout', // base 70.15, strategy score fallback 4.55
      capitalCalledPercent: 95, // 5
      fundAgeYears: 8, // 5
      region: 'USA/Canada', // 5
      investmentMultiple: 1.6, // 5
      fundCommitmentMillions: 2000, // 5
      offshore: false,
      fofOrFeeder: false,
    });

    expect(result.basePrice).toBe(70.15);
    expect(result.prelimTotalScore).toBe(25);
    expect(result.totalScore).toBe(29.55); // 25 + 4.55
    expect(result.offshoreAdjustment).toBe(0);
    expect(result.fofFeederAdjustment).toBe(0);
    expect(result.medianPricePercentOfNav).toBe(99.7); // 70.15 + 29.55 = 99.7
    expect(result.sourceLabel).toBe('[Source: FundsXP Median Secondary Price Calculator - Pricing]');
  });

  it('applies offshore and FOF/feeder discounts after score calculation', () => {
    const result = calculateMedianPrice({
      strategy: 'venture seed', // base 62.35, strategy score 3.51
      capitalCalledPercent: 20, // 1
      fundAgeYears: 14, // 1
      region: 'Rest of World', // 3
      investmentMultiple: 0.8, // 2
      fundCommitmentMillions: 1, // 2
      offshore: true,
      fofOrFeeder: true,
    });

    expect(result.basePrice).toBe(62.35);
    // called:1 + age:1 + region:3 + mult:2 + fund:2 = 9
    expect(result.prelimTotalScore).toBe(9);
    // preAdj = 74.86
    // offAdj = -(74.86 * 0.075) = -5.6145
    // preAdj += offAdj -> 69.2455
    // fofAdj = -(69.2455 * 0.075) = -5.1934125
    // ventureAdj = -(64.0520875 * 0.075) = -4.80390...
    // final = 64.0520875 - 4.80390... = 59.2481... -> 59.25
    expect(result.offshoreAdjustment).toBeCloseTo(-5.6145);
    expect(result.fofFeederAdjustment).toBeCloseTo(-5.1934125);
    expect(result.medianPricePercentOfNav).toBe(59.25);
  });

  it('uses score 3 defaults for missing optional age, region, multiple, and commitment inputs', () => {
    const result = calculateMedianPrice({
      strategy: 'buyout', // base 70.15, strat 4.55
      capitalCalledPercent: 40, // score 2
      offshore: false,
      fofOrFeeder: true,
    });

    // called:2 + age:3 + region:3 + mult:3 + fund:4 = 15
    expect(result.prelimTotalScore).toBe(15);
    expect(result.totalScore).toBe(19.55); // 15 + 4.55
    // preAdj = 70.15 + 19.55 = 89.70
    // fofAdj = -(89.70 * 0.075) = -6.7275
    // final = 89.70 - 6.7275 = 82.9725 -> 82.97
    expect(result.fofFeederAdjustment).toBeCloseTo(-6.7275);
    expect(result.medianPricePercentOfNav).toBe(82.97);
    expect(result.warnings).toContain('Fund age missing; used average score 3.');
    expect(result.warnings).toContain('Region missing; used average score 3.');
    expect(result.warnings).toContain('Investment multiple missing; used average score 3.');
    expect(result.warnings).toContain('Fund commitment size missing; assumed $1 billion industry average.');
  });

  it('throws when called percent is missing because the source formula requires it', () => {
    expect(() => calculateMedianPrice({ strategy: 'buyout' })).toThrow('capitalCalledPercent is required');
  });

  it('extracts pricing inputs from a natural-language user prompt', () => {
    const inputs = extractPricingInputs(
      'Estimate price for an 8 year old buyout fund, 85% called, 1.3x TVPI, Western Europe, offshore feeder fund. My allocation is $10m and fund size is $500m'
    );

    expect(inputs).toMatchObject({
      strategy: 'buyout',
      capitalCalledPercent: 85,
      fundAgeYears: 8,
      region: 'Western Europe',
      investmentMultiple: 1.3,
      fundCommitmentMillions: 500,
      offshore: true,
      fofOrFeeder: true,
    });
  });

  it('only runs the pricing calculator for pricing-estimate prompts with usable inputs', () => {
    expect(shouldRunPricingCalculator('Estimate secondary price for a buyout fund with 85% called.')).toBe(true);
    expect(shouldRunPricingCalculator('Explain secondary market terminology.')).toBe(false);
  });

  it('formats calculator output as source-labeled tool context for the AI', () => {
    const result = calculateMedianPrice({
      strategy: 'buyout middle market', // base 70.15, strat 5
      capitalCalledPercent: 85, // 4
      fundAgeYears: 8, // 5
      region: 'Western Europe', // 4
      investmentMultiple: 1.3, // 4
      fundCommitmentMillions: 500, // 4
      offshore: true,
      fofOrFeeder: true,
    });

    // prelim: 4 + 5 + 4 + 4 + 4 = 21
    // total: 21 + 5 = 26
    // preAdj = 70.15 + 26 = 96.15
    // offAdj = -(96.15 * 0.075) = -7.21125
    // preAdj = 88.93875
    // fofAdj = -(88.93875 * 0.075) = -6.67040625
    // final = 82.26834375 -> 82.27
    const context = formatPricingToolContext(result);

    expect(context).toContain('=== DETERMINISTIC PRICING CALCULATOR RESULT ===');
    expect(context).toContain('Secondary Median Price Estimate: 82.27 of NAV');
    expect(context).toContain('[Source: FundsXP Median Secondary Price Calculator - Pricing]');
  });
});

describe('Private Company Pricing calculator', () => {
  it('calculates private company price matching the Phase 5 formula', () => {
    // Inputs: basePrice=$20, 20% L2Y rev growth, positive cash flow, 20% next 12m growth, 1.5x preference, no exit
    const { calculatePrivateCompanyPrice } = require('../pricingCalculator.mjs');
    const result = calculatePrivateCompanyPrice({
      basePrice: 20,
      l2yRevenueGrowth: 20, // score 6
      ltmCashFlowPositive: true, // score 6
      next12mRevenueGrowth: 20, // score 6
      liquidationPreference: 1.5,
      exitScenarioYes: false
    });

    // avg score = (6+6+6)/3 = 6
    // score factor = 6 / 5.0 = 1.2
    // liqPrefFactor = 1.05
    // price = 20 * 1.2 * 1.05 = 25.20
    expect(result.secondaryPrice).toBeCloseTo(25.20);
  });

  it('extracts private company pricing inputs from a natural language prompt', () => {
    const { extractPrivateCompanyInputs } = require('../pricingCalculator.mjs');
    const inputs = extractPrivateCompanyInputs(
      'We are looking to sell our shares in a private company. Last cap round price is $50.00. L2Y revenue growth of 25%, positive cash flow, 25% projected revenue growth, and common stock with no preference.'
    );

    expect(inputs).toMatchObject({
      basePrice: 50.00,
      l2yRevenueGrowth: 25,
      ltmCashFlowPositive: true,
      next12mRevenueGrowth: 25,
      liquidationPreference: 0,
      exitScenarioYes: false
    });
  });
});

describe('Warrant Pricing calculator', () => {
  it('calculates warrant price and applies LG Allen discounts', () => {
    const { calculateWarrantPrice } = require('../pricingCalculator.mjs');
    const result = calculateWarrantPrice({
      stockPrice: 100,
      exercisePrice: 100,
      yearsToMaturity: 1,
      riskFreeRate: 0.05,
      next12mRevenueGrowth: 15, // gives volatility 0.2
      isExitUncertain: true
    });

    // Black Scholes Call Price for S=100, K=100, T=1, r=0.05, v=0.2 is approx 10.4506
    expect(result.blackScholesPrice).toBeCloseTo(10.45, 1);
    // Base discount 20%, exit discount 15%
    // 10.4506 * 0.8 * 0.85 = 7.106
    expect(result.lgAllenEstimatedPrice).toBeCloseTo(7.11, 1);
  });

  it('extracts warrant inputs from natural language', () => {
    const { extractWarrantInputs } = require('../pricingCalculator.mjs');
    const inputs = extractWarrantInputs(
      'Warrant pricing: stock price is $120.50, exercise price is $100. 5 years to maturity. US Treasury Yield is 4.5% and estimated revenue growth of 30%. exit is uncertain.'
    );

    expect(inputs).toMatchObject({
      stockPrice: 120.5,
      exercisePrice: 100,
      yearsToMaturity: 5,
      riskFreeRate: 0.045,
      next12mRevenueGrowth: 30,
      isExitUncertain: true
    });
  });

  it('extracts direct volatility and restriction from conversational warrant prompt', () => {
    const { extractWarrantInputs, calculateWarrantPrice } = require('../pricingCalculator.mjs');
    const inputs = extractWarrantInputs(
      'Can you price a warrant for me? The stock price is currently $120.50 and the exercise price is $100. It has 5 years to maturity. Use a 4.5% interest rate and 30% volatility. Also, the warrant is restricted.'
    );

    expect(inputs.stockPrice).toBe(120.5);
    expect(inputs.exercisePrice).toBe(100);
    expect(inputs.yearsToMaturity).toBe(5);
    expect(inputs.riskFreeRate).toBeCloseTo(0.045);
    expect(inputs.volatility).toBeCloseTo(0.30);
    expect(inputs.isRestricted).toBe(true);

    const result = calculateWarrantPrice(inputs);
    expect(result.blackScholesPrice).toBeCloseTo(51.18, 1);
    expect(result.lgAllenEstimatedPrice).toBeCloseTo(34.80, 1);
    expect(result.acpEstimatedPrice).toBeCloseTo(34.80, 1);
  });
});

describe('Continuation Fund Pricing & Evaluation Engine (Larry docx validation)', () => {
  it('validates Larry backtest: Strong Buyout Fund 90% called, 13+ age, USA, 1.5x IM, $1b commitment = 97.30', () => {
    const { calculateContinuationFundPrice, extractContinuationFundInputs } = require('../pricingCalculator.mjs');
    
    const inputs = extractContinuationFundInputs(
      'Estimate secondary median price for Strong Buyout Fund (Mega), 90% Called, 13+ Underlying Fund Age, USA Region, 1.5x IM, and $1b CF Cmt Size.'
    );

    expect(inputs.strategyKey).toBe('Buyout_Mega');
    expect(inputs.calledPct).toBe(90);
    expect(inputs.fundAgeYears).toBe(13);
    expect(inputs.region).toBe('USA/Canada');
    expect(inputs.investmentMultiple).toBe(1.5);
    expect(inputs.commitmentSizeMillions).toBe(1000);

    const result = calculateContinuationFundPrice(inputs);
    expect(result.baseScore).toBe(70.15);
    expect(result.subScore).toBe(4.15);
    expect(result.scores.calledScore).toBe(5);
    expect(result.scores.holdingScore).toBe(3);
    expect(result.scores.regionScore).toBe(5);
    expect(result.scores.multipleScore).toBe(5);
    expect(result.scores.assetScore).toBe(5);
    expect(result.prelimTotalScore).toBe(23);
    expect(result.secondaryPrice).toBe(97.30);
  });

  it('validates Larry evaluation report: Rollover recommended if client objectives score > 3.5', () => {
    const { evaluateCFvsClientObjectives } = require('../pricingCalculator.mjs');

    const cfTerms = {
      projectedNetMOIC: 2.5,
      projectedNetIRR: 20,
      managementFee: 2.0,
      carriedInterest: 25.0,
      preferredReturn: 6.0,
      holdingPeriod: 5.0,
      gpCapitalContribution: 15.0,
      singleAsset: false
    };

    const lpObjectives = {
      minMOIC: 2.0,
      minIRR: 8.0,
      maxMgmtFee: 2.0,
      maxCarry: 15.0,
      minPrefReturn: 8.0,
      maxHoldingPeriod: 5.0,
      minGPContribution: 12.0,
      acceptSingleAsset: true
    };

    const evalResult = evaluateCFvsClientObjectives(cfTerms, lpObjectives);
    expect(evalResult.evaluations.length).toBe(8);
    expect(evalResult.averageGrade).toBeGreaterThan(3.5);
    expect(evalResult.finalRecommendation).toBe('Rollover');
  });

  it('correctly prices Common stock junior to preferred round with Table 5 factors and senior preferred reference', () => {
    const { extractPrivateCompanyInputs, calculatePrivateCompanyPrice, formatPrivateCompanyToolContext } = require('../pricingCalculator.mjs');
    
    // Test 1: Common stock with 1.0x non-participating preferred
    const nonPartInputs = extractPrivateCompanyInputs(
      'Please estimate the secondary median price for Common stock in a private cybersecurity company. The last round was Series B Preferred at $30/share 6 months ago, LTM revenue growth is 60%, cash flow is positive, and the Series B carries a 1.0x non-participating liquidation preference.'
    );
    expect(nonPartInputs.liquidationPreference).toBe(0);
    expect(nonPartInputs.isParticipating).toBe(false);
    expect(nonPartInputs.basePrice).toBe(30);

    const nonPartResult = calculatePrivateCompanyPrice(nonPartInputs);
    // scoreFactor = 1.2, liqPrefFactor = 0.90 (per Table 5), price = 30 * 1.2 * 0.90 = 32.40
    // Senior preferred price (1.0x preference) = 30 * 1.2 * 1.00 = 36.00
    expect(nonPartResult.scores.liquidationPreferenceFactor).toBe(0.90);
    expect(nonPartResult.secondaryPrice).toBeCloseTo(32.40, 2);
    expect(nonPartResult.seniorPreferredSecondaryPrice).toBeCloseTo(36.00, 2);
    expect(nonPartResult.seniorPreferredName).toContain('Series B');

    const context = formatPrivateCompanyToolContext(nonPartResult);
    expect(context).toContain('| Topic | Response |');
    expect(context).toContain('Underwriting Highlights');
    expect(context).toContain('Common Stock - junior to preferred stack');
    expect(context).toContain('Senior Preferred Reference Secondary Price: $36.00 per share');
    expect(context).toContain('priced 10% below');

    // Test 2: Common stock with 1.0x fully participating preferred (double-dip overhang)
    const partInputs = extractPrivateCompanyInputs(
      'Can you estimate the secondary median price for Common stock in a private tech firm? The Series A round was at $30.00 with a 1.0x fully participating liquidation preference, 60% revenue growth, positive cash flow.'
    );
    expect(partInputs.liquidationPreference).toBe(0);
    expect(partInputs.isParticipating).toBe(true);

    const partResult = calculatePrivateCompanyPrice(partInputs);
    // scoreFactor = 1.2, liqPrefFactor = 0.85, price = 30 * 1.2 * 0.85 = 30.60
    expect(partResult.scores.liquidationPreferenceFactor).toBe(0.85);
    expect(partResult.secondaryPrice).toBeCloseTo(30.60, 2);
    expect(partResult.seniorPreferredSecondaryPrice).toBeCloseTo(37.80, 2);

    const partContext = formatPrivateCompanyToolContext(partResult);
    expect(partContext).toContain('Common Stock - junior to participating preferred stack');
  });

  it('prices warrant with Larry benchmark defaults (stock $2.00, strike $3.00, 3 yrs, unspecified vol & yield)', () => {
    const { extractWarrantInputs, calculateWarrantPrice, formatWarrantToolContext } = require('../pricingCalculator.mjs');
    
    const inputs = extractWarrantInputs(
      'Can you price a warrant for me? The stock price is currently $2.00 and the exercise price is $3.00. It has 3 years to maturity.'
    );
    expect(inputs.stockPrice).toBe(2.00);
    expect(inputs.exercisePrice).toBe(3.00);
    expect(inputs.yearsToMaturity).toBe(3);
    expect(inputs.riskFreeRate).toBeUndefined(); // Unspecified by user
    expect(inputs.volatility).toBeUndefined();   // Unspecified by user

    const result = calculateWarrantPrice(inputs);
    // Verifies benchmark fallbacks: 4.5% Treasury yield, 80% private tech volatility
    expect(result.input.normalizedRiskFreeRate).toBe(0.045);
    expect(result.input.derivedVolatility).toBe(0.80);
    expect(result.input.isRestricted).toBe(true);

    // Call price > 0, discounts applied: 20% illiquidity and 15% resale restriction
    expect(result.blackScholesPrice).toBeGreaterThan(0);
    expect(result.lgAllenEstimatedPrice).toBeCloseTo(result.blackScholesPrice * 0.8 * 0.85, 2);

    const warrantContext = formatWarrantToolContext(result);
    expect(warrantContext).toContain('| Topic | Response |');
    expect(warrantContext).toContain('Underwriting Highlights');
    expect(warrantContext).toContain('Last capital round price');
    expect(warrantContext).toContain('CLEAN TABLE CELLS');
    expect(warrantContext).toContain('NO STOCK PRICE BOILERPLATE SENTENCE');
  });

  it('correctly extracts relative and explicit capital round dates', () => {
    const { extractDateOfLastRound, extractPrivateCompanyInputs } = require('../pricingCalculator.mjs');
    const refDate = new Date('2026-10-26T12:00:00Z');
    
    const res6m = extractDateOfLastRound('The last round was Series B Preferred at $30/share 6 months ago', refDate);
    expect(res6m).toBe('Approximately April 2026 (per user statement of "6 months ago")');

    const resExplicit = extractDateOfLastRound('closed in March 2025 at $15/share', refDate);
    expect(resExplicit).toBe('March 2025');

    const pcInputs = extractPrivateCompanyInputs(
      'Series B Preferred at $30/share 6 months ago, 60% revenue growth, positive cash flow'
    );
    expect(pcInputs.roundDateDescription).toContain('ago');
  });
});


