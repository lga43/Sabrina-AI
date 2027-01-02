import { FUND_STRATEGIES, FUND_SCORE_TABLES, FUND_ADJUSTMENTS, CF_SCORE_TABLES, CF_ADJUSTMENTS } from './fundStrategies.mjs';
// Sabrina port: bundled import instead of reading the file from disk on each call.
import basePriceConfig from './basePriceConfig.json' with { type: 'json' };

const SOURCE_LABEL = '[Source: FundsXP Median Secondary Price Calculator - Pricing]';

function getBasePrice(strategy) {
  const config = basePriceConfig;
  return config[strategy] || config['buyout'] || 70.15;
}

// Risk/Return profiles sourced from: Risk Return Profiles_Private Capital Funds 2026-8-23 4pm
const STRATEGY_RISK_PROFILE = new Map([
  ['balanced',                             { risk: 'Moderate to High',    target: '15% â€“ 20% IRR', driver: 'Mitigates early-stage startup loss ratios by blending them with shorter-horizon, late-stage revenue growth.' }],
  ['buyout large',                         { risk: 'Moderate',             target: '15% â€“ 18% IRR', driver: 'Operational scale, global expansion, and structural cost efficiencies in established market leaders.' }],
  ['buyout mega',                          { risk: 'Low to Moderate',      target: '12% â€“ 15% IRR', driver: 'Heavy financial engineering (LBO leverage), corporate take-privates, and steady, mature cash flows.' }],
  ['buyout middle market',                 { risk: 'Moderate',             target: '18% â€“ 22% IRR', driver: 'Sourcing alpha via professionalizing family or founder-led firms and executing aggressive buy-and-build roll-ups.' }],
  ['buyout lower middle market',           { risk: 'Moderate to High',     target: '20% â€“ 25%+ IRR', driver: 'Low entry multiples balanced against higher corporate operational volatility and thinner executive teams.' }],
  ['co investment',                        { risk: 'High (Asset Concentrated)', target: '15% â€“ 25% IRR', driver: 'Heavy single-company concentration risk, but drives higher net returns due to its fee-free, carry-free structure.' }],
  ['distressed debt',                      { risk: 'High',                 target: '15% â€“ 20% IRR', driver: 'Buying corporate debt at a steep discount to execute loan-to-own restructurings or operational turnarounds.' }],
  ['feeder fund of funds',                 { risk: 'Low to Moderate',      target: '8% â€“ 12% Net IRR', driver: 'Maximum manager and vintage diversification, drag-weighted by an extra layer of structural fees.' }],
  ['growth',                               { risk: 'Moderate to High',     target: '18% â€“ 23% IRR', driver: 'Minority equity stakes in rapidly expanding, proven companies requiring scale capital without buyout leverage.' }],
  ['mezzanine preferred equity',           { risk: 'Moderate to High',     target: '13% â€“ 16% IRR', driver: 'Subordinated equity-tier risk paying high compounding PIK dividends, with liquidation priority over common stock.' }],
  ['natural resources agriculture & farmland', { risk: 'Low to Moderate',  target: '7% â€“ 11% IRR', driver: 'Highly defensive real asset appreciation mixed with steady, low-correlation agricultural cash yields.' }],
  ['natural resources energy',             { risk: 'High',                 target: '12% â€“ 18% IRR', driver: 'Commodity price volatility tied directly to upstream drilling, midstream storage infrastructure, and downstream processing.' }],
  ['natural resources metals & mining',    { risk: 'High',                 target: '15% â€“ 20% IRR', driver: 'High upfront development capital and cyclical macro pricing, balanced by long-term strategic value in electrification metals.' }],
  ['natural resources renewables',         { risk: 'Low to Moderate',      target: '8% â€“ 12% IRR', driver: 'Infrastructure-like asset profile backed by long-term power purchase agreements (PPAs) and predictable utility cash flows.' }],
  ['natural resources timberland',         { risk: 'Low',                  target: '6% â€“ 9% IRR', driver: 'Biological tree growth independent of stock markets, serving as an excellent inflation hedge and carbon-sequestration play.' }],
  ['natural resources water',              { risk: 'Moderate',             target: '9% â€“ 13% IRR', driver: 'Secular scarcity plays driven by infrastructure upgrades, treatment facilities, and localized water rights acquisition.' }],
  ['private credit mezzanine subordinated debt', { risk: 'Moderate',       target: '11% â€“ 14% IRR', driver: 'Junior debt cash/PIK yields coupled with equity warrants to capture structural corporate growth.' }],
  ['private credit senior secured',        { risk: 'Low to Moderate',      target: '8% â€“ 11% IRR', driver: 'Floating interest rates combined with first-lien legal protections and a blanket claim on company assets.' }],
  ['real estate core',                     { risk: 'Low',                  target: '6% â€“ 8% IRR', driver: 'Institutional-grade, fully occupied properties in major gateway cities acting as stable income-generating assets.' }],
  ['real estate core plus',                { risk: 'Low to Moderate',      target: '8% â€“ 11% IRR', driver: 'High-quality assets requiring minor physical or operational modernizations to maximize rental streams.' }],
  ['real estate opportunistic',            { risk: 'High',                 target: '15%+ IRR', driver: 'Complex ground-up developments, severe asset distress, or major zoning/entitlement restructuring with zero initial cash flow.' }],
  ['real estate value add',                { risk: 'Moderate to High',     target: '11% â€“ 15% IRR', driver: 'Deep physical renovations, rebranding, and aggressive re-leasing of mismanaged or outdated properties.' }],
  ['secondaries direct',                   { risk: 'Moderate',             target: '15% â€“ 18% IRR', driver: 'Buying specific portfolio company stakes from existing LPs at a discount, providing rapid visibility into seasoned assets.' }],
  ['secondaries fund of funds',            { risk: 'Low to Moderate',      target: '12% â€“ 15% IRR', driver: 'Purchasing bundles of older LP stakes at a discount to completely bypass the early-vintage J-curve drag.' }],
  ['special situations',                   { risk: 'High',                 target: '15% â€“ 22% IRR', driver: 'Highly structured, bespoke capital solutions deployed during unique corporate events, spin-offs, or complex litigation.' }],
  ['turnaround',                           { risk: 'High to Very High',    target: '20% â€“ 25%+ IRR', driver: 'Radical management overhaul and financial restructuring of operationally broken or near-insolvent companies.' }],
  ['venture debt',                         { risk: 'Moderate',             target: '12% â€“ 15% IRR', driver: 'Senior-ranking loans extended to venture-backed startups, buffered by equity options or warrants to juice yields.' }],
  ['venture early stage',                  { risk: 'High to Very High',    target: '22% â€“ 28%+ IRR', driver: 'Massive write-off exposure across a broad portfolio, requiring a few explosive "home runs" to carry the fund\'s returns.' }],
  ['venture late stage',                   { risk: 'Moderate to High',     target: '15% â€“ 20% IRR', driver: 'Pre-IPO momentum and product scaling, carrying shorter paths to a public exit but higher valuation compression risk.' }],
  ['venture seed',                         { risk: 'Very High',            target: '25% â€“ 30%+ IRR', driver: 'The highest asset-class risk profile; investing in unproven concepts and teams where the vast majority of bets go to zero.' }],
  // Hedge Funds
  ['long short equity',                    { risk: 'Moderate',             target: '8% â€“ 12% Net IRR', driver: 'Exploiting long/short equity pricing inefficiencies while neutralizing broad market beta.' }],
  ['equity market neutral',                { risk: 'Low to Moderate',      target: '5% â€“ 8% Net IRR', driver: 'Exploiting short-horizon pricing inefficiencies between paired long/short equity positions while neutralizing market beta.' }],
  ['sector focused',                       { risk: 'Moderate to High',     target: '10% â€“ 15% Net IRR', driver: 'Deep sector expertise used to identify mispriced securities within a concentrated industry universe.' }],
  ['fixed income arbitrage',               { risk: 'Low to Moderate',      target: '5% â€“ 8% Net IRR', driver: 'Capturing yield spread differentials and duration mismatches across fixed income instruments.' }],
  ['convertible arbitrage',                { risk: 'Low to Moderate',      target: '6% â€“ 9% Net IRR', driver: 'Exploiting pricing inefficiencies between convertible bonds and the underlying equity.' }],
  ['volatility arbitrage',                 { risk: 'Moderate',             target: '7% â€“ 10% Net IRR', driver: 'Trading the spread between implied and realized volatility across equity and fixed income markets.' }],
  ['merger arbitrage',                     { risk: 'Low to Moderate',      target: '5% â€“ 8% Net IRR', driver: 'Capturing the spread between current trading price and deal consideration in announced M&A transactions.' }],
  ['distressed restructuring',             { risk: 'High',                 target: '12% â€“ 18% Net IRR', driver: 'Acquiring distressed debt at steep discounts, then driving restructuring to unlock equity or recovery value.' }],
  ['activist',                             { risk: 'High',                 target: '12% â€“ 18% Net IRR', driver: 'Taking concentrated equity stakes and publicly pressuring management to unlock shareholder value.' }],
  ['global macro',                         { risk: 'Moderate to High',     target: '8% â€“ 14% Net IRR', driver: 'Top-down macro theses expressed through currencies, rates, equities, and commodities across global markets.' }],
  ['managed futures',                      { risk: 'Moderate',             target: '6% â€“ 10% Net IRR', driver: 'Systematic trend-following across diversified futures markets with low correlation to traditional assets.' }],
  ['multi strategy',                       { risk: 'Moderate',             target: '8% â€“ 12% Net IRR', driver: 'Allocating across multiple hedge fund strategies within one vehicle to smooth returns and reduce single-strategy risk.' }],
  // Legacy
  ['buyout',                               { risk: 'Moderate',             target: '15% â€“ 22% IRR', driver: 'Financial leverage, operational improvement, and multiple expansion across leveraged buyout transactions.' }],
  ['private credit',                       { risk: 'Low to Moderate',      target: '8% â€“ 14% IRR', driver: 'Direct lending with strong legal protections, floating rates, and covenant packages providing downside protection.' }],
  ['natural resources',                    { risk: 'Moderate to High',     target: '10% â€“ 18% IRR', driver: 'Real asset appreciation and commodity-linked income streams from energy, mining, or agricultural assets.' }],
  ['secondaries',                          { risk: 'Moderate',             target: '12% â€“ 18% IRR', driver: 'Purchasing LP interests at a discount on the secondary market, bypassing J-curve drag.' }],
  ['real estate',                          { risk: 'Low to Moderate',      target: '8% â€“ 15% IRR', driver: 'Income generation and capital appreciation from physical property assets.' }],
  ['venture',                              { risk: 'High to Very High',    target: '20% â€“ 30%+ IRR', driver: 'High-risk, high-reward equity investments in early-stage companies with outsized return potential.' }],
]);

const STRATEGY_SCORE = new Map([
  ['balanced', 4.05],
  ['buyout large', 4.55],
  ['buyout mega', 4.15],
  ['buyout middle market', 5.00],
  ['buyout lower middle market', 3.55],
  ['co investment', 4.15],
  ['distressed debt', 4.25],
  ['feeder fund of funds', 4.58],
  ['growth', 5.00],
  ['mezzanine preferred equity', 4.15],
  ['natural resources agriculture & farmland', 3.55],
  ['natural resources energy', 4.25],
  ['natural resources metals & mining', 4.15],
  ['natural resources renewables', 3.52],
  ['natural resources timberland', 4.05],
  ['natural resources water', 4.58],
  ['private credit mezzanine subordinated debt', 4.25],
  ['private credit senior secured', 4.75],
  ['real estate core', 4.57],
  ['real estate core plus', 4.15],
  ['real estate opportunistic', 3.55],
  ['real estate value add', 4.25],
  ['secondaries direct', 4.10],
  ['secondaries fund of funds', 4.58],
  ['special situations', 4.15],
  ['turnaround', 3.58],
  ['venture debt', 3.45],
  ['venture early stage', 3.75],
  ['venture late stage', 4.05],
  ['venture seed', 3.51],
  
  // Hedge Funds
  ['long short equity', 4.25],
  ['equity market neutral', 4.50],
  ['sector focused', 4.00],
  ['fixed income arbitrage', 4.50],
  ['convertible arbitrage', 4.25],
  ['volatility arbitrage', 4.10],
  ['merger arbitrage', 4.50],
  ['distressed restructuring', 3.75],
  ['activist', 3.75],
  ['global macro', 4.00],
  ['managed futures', 3.75],
  ['multi strategy', 4.00],

  // Legacy mappings for tests
  ['buyout', 4.55],
  ['private credit', 4.75],
  ['natural resources', 4.25],
  ['secondaries', 4.10],
  ['real estate', 4.57],
  ['venture', 4.05]
]);

function getTopLevelStrategy(normalizedStrategy) {
  if (normalizedStrategy.includes('buyout') || normalizedStrategy.includes('secondaries')) return 'buyout';
  if (normalizedStrategy.includes('growth') || normalizedStrategy === 'balanced' || normalizedStrategy === 'co investment') return 'growth';
  if (normalizedStrategy === 'distressed debt' || normalizedStrategy === 'special situations' || normalizedStrategy === 'turnaround' || normalizedStrategy === 'venture debt') return 'distressed debt';
  if (normalizedStrategy.includes('infrastructure')) return 'infrastructure';
  if (normalizedStrategy.includes('mezzanine') || normalizedStrategy.includes('private credit')) return 'loans';
  if (normalizedStrategy.includes('natural resources')) return 'natural resources';
  if (normalizedStrategy.includes('real estate')) return 'real estate';
  if (normalizedStrategy.includes('venture') && normalizedStrategy !== 'venture debt') return 'venture';
  if (normalizedStrategy.includes('long short') || normalizedStrategy.includes('equity market neutral') || normalizedStrategy.includes('sector focused')) return 'equity long/short';
  if (normalizedStrategy.includes('merger arb') || normalizedStrategy.includes('restructuring') || normalizedStrategy === 'activist') return 'event-driven';
  if (normalizedStrategy.includes('global macro') || normalizedStrategy.includes('managed futures')) return 'global macro & futures';
  if (normalizedStrategy.includes('arbitrage') || normalizedStrategy.includes('relative value')) return 'relative value';
  return 'buyout';
}

function roundPrice(value) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/**
 * Risk Profile / Target Return / Primary Driver for a strategy label as written in a portfolio
 * file ("Buyout Middle-Mkt", "Distressed Debt"). Returns null when the strategy is not in the
 * ingested risk-profile table, so callers can say so instead of guessing.
 */
export function lookupStrategyRiskProfile(strategy) {
  if (typeof strategy !== 'string') return null;
  const key = strategy.toLowerCase()
    .replace(/[-_/]/g, ' ')
    .replace(/\bmkt\b/g, 'market')
    .replace(/\s+/g, ' ')
    .trim();
  return STRATEGY_RISK_PROFILE.get(key) || null;
}

function normalizeStrategy(strategy) {
  if (!strategy || typeof strategy !== 'string') return undefined;
  const normalized = strategy.toLowerCase().replace(/[-_]/g, ' ').replace(/\s+/g, ' ').trim();
  if (normalized === 'vc') return 'venture';
  if (normalized === 'pe') return 'buyout';
  if (normalized === 'credit') return 'private credit';
  if (normalized === 'debt') return 'private debt';
  if (normalized === 'fund of funds' || normalized === 'fof') return 'feeder fund of funds';
  return STRATEGY_SCORE.has(normalized) ? normalized : undefined;
}

function scoreCapitalCalled(percent) {
  if (typeof percent !== 'number' || Number.isNaN(percent)) {
    throw new Error('capitalCalledPercent is required');
  }
  if (percent < 0 || percent > 100) {
    throw new Error('capitalCalledPercent must be between 0 and 100');
  }
  if (percent >= 90) return 5;
  if (percent >= 70) return 4;
  if (percent >= 55) return 3;
  if (percent >= 25) return 2;
  return 1;
}

// Standard fund age scoring (buyout / growth / credit optimal window: 7â€“9 years)
function scoreFundAge(ageYears, topLevelStrategy) {
  if (typeof ageYears !== 'number' || Number.isNaN(ageYears)) return undefined;

  // Venture funds have a later maturity profile: distributions peak at 10â€“12 years,
  // not 7â€“9 years. Apply a venture-specific age scoring table.
  if (topLevelStrategy === 'venture') {
    if (ageYears >= 1 && ageYears <= 3) return 1;
    if (ageYears >= 4 && ageYears <= 6) return 2;
    if (ageYears >= 7 && ageYears <= 9) return 3;   // mid-cycle, still deploying
    if (ageYears >= 10 && ageYears <= 12) return 5; // peak harvest window
    if (ageYears >= 13) return 2;                   // late-tail, modest liquidity
    return undefined;
  }

  // Standard (buyout / growth / credit / real assets)
  if (ageYears >= 1 && ageYears <= 3) return 1;
  if (ageYears >= 4 && ageYears <= 6) return 4;
  if (ageYears >= 7 && ageYears <= 9) return 5;
  if (ageYears >= 10 && ageYears <= 12) return 2;
  if (ageYears >= 13) return 1;
  return undefined;
}

function normalizeRegion(region) {
  if (!region || typeof region !== 'string') return undefined;
  const normalized = region.toLowerCase().replace(/[-_]/g, ' ').replace(/\s+/g, ' ').trim();
  if (['usa/canada', 'us/canada', 'usa canada', 'us canada', 'north america', 'usa', 'united states', 'canada'].includes(normalized)) {
    return 'USA/Canada';
  }
  if (['western europe', 'europe'].includes(normalized)) {
    return 'Western Europe';
  }
  if (['rest of world', 'row', 'global ex us', 'global ex usa'].includes(normalized)) {
    return 'Rest of World';
  }
  return undefined;
}

function scoreRegion(region) {
  const normalized = normalizeRegion(region);
  if (normalized === 'USA/Canada') return 5;
  if (normalized === 'Western Europe') return 4;
  if (normalized === 'Rest of World') return 3;
  return undefined;
}

function scoreInvestmentMultiple(multiple, topLevelStrategy) {
  if (typeof multiple !== 'number' || Number.isNaN(multiple)) return undefined;

  // For venture funds, NAV >> Called is the norm (unrealised appreciation),
  // not a signal of exceptional performance. Require a higher TVPI bar before
  // awarding top marks, and score more conservatively at standard multiples.
  if (topLevelStrategy === 'venture') {
    if (multiple >= 2.5) return 5;  // truly exceptional venture TVPI
    if (multiple >= 1.5) return 3;  // normal unrealised appreciation
    if (multiple >= 1.0) return 2;  // at or slightly above cost
    return 1;
  }

  // Standard (buyout / growth / credit)
  if (multiple >= 1.5) return 5;
  if (multiple >= 1.0) return 4;
  return 2;
}

function scoreFundCommitmentSize(sizeMillions) {
  if (typeof sizeMillions !== 'number' || Number.isNaN(sizeMillions)) return undefined;
  if (sizeMillions >= 2000) return 5;
  if (sizeMillions >= 500) return 4;
  if (sizeMillions >= 100) return 3;
  return 2;
}

function scoreStrategy(strategy) {
  if (!strategy) return undefined;
  
  if (strategy.includes('+') || strategy.includes(' and ')) {
    const parts = strategy.split(/\+| and /).map(s => normalizeStrategy(s.trim())).filter(Boolean);
    if (parts.length > 0) {
      const sum = parts.reduce((acc, part) => acc + (STRATEGY_SCORE.get(part) ?? 3), 0);
      return sum / parts.length;
    }
  }

  const normalized = normalizeStrategy(strategy);
  if (!normalized) return undefined;
  return STRATEGY_SCORE.get(normalized) ?? 3;
}

function scoreOrDefault(score, label, warnings) {
  if (typeof score === 'number') return score;
  warnings.push(`${label} missing; used average score 3.`);
  return 3;
}

export function calculateMedianPrice(input = {}) {
  const strategy = normalizeStrategy(input.strategy) || 'buyout';
  const warnings = [];
  if (!normalizeStrategy(input.strategy)) {
    warnings.push('Strategy missing or unrecognized; used buyout base price.');
  }

  const topLevel = getTopLevelStrategy(strategy);

  const calledScore = scoreCapitalCalled(input.capitalCalledPercent);
  const ageScore = scoreOrDefault(scoreFundAge(input.fundAgeYears, topLevel), 'Fund age', warnings);
  const regionScore = scoreOrDefault(scoreRegion(input.region), 'Region', warnings);
  const multipleScore = scoreOrDefault(scoreInvestmentMultiple(input.investmentMultiple, topLevel), 'Investment multiple', warnings);
  const strategyScore = scoreOrDefault(scoreStrategy(strategy), 'Strategy', warnings);
  
  let fundCommitmentScore = scoreFundCommitmentSize(input.fundCommitmentMillions);
  if (fundCommitmentScore === undefined) {
    warnings.push('Fund commitment size missing; assumed $1 billion industry average.');
    fundCommitmentScore = 4; // Score for $1B
  }
  
  const prelimTotalScore = calledScore + ageScore + regionScore + multipleScore + fundCommitmentScore;
  const totalScore = strategyScore + prelimTotalScore;
  
  const currentBasePrice = getBasePrice(topLevel);
  let preAdjustmentTotal = currentBasePrice + totalScore;
  
  const offshoreAdjustment = input.offshore ? -(preAdjustmentTotal * 0.075) : 0;
  preAdjustmentTotal += offshoreAdjustment;
  
  const fofFeederAdjustment = (input.fofOrFeeder || (input.navMillions !== undefined && input.navMillions < 1)) ? -(preAdjustmentTotal * 0.075) : 0;
  preAdjustmentTotal += fofFeederAdjustment;

  // Venture funds trade at a structural liquidity discount vs. buyout / growth:
  // buyers are fewer, hold periods longer, and distributions back-weighted.
  // A -7.5% secondary market liquidity adjustment is applied to venture strategies.
  const ventureLiquidityAdjustment = (topLevel === 'venture') ? -(preAdjustmentTotal * 0.075) : 0;
  preAdjustmentTotal += ventureLiquidityAdjustment;
  
  const medianPricePercentOfNav = roundPrice(preAdjustmentTotal);
  
  const estimatedProceedsAmount = input.navMillions ? roundPrice((medianPricePercentOfNav / 100) * input.navMillions) : undefined;

  return {
    sourceLabel: SOURCE_LABEL,
    formula: `Median Price Estimate (as percent of NAV) = (Base Price (${currentBasePrice}) + Sub-Strategy Score (${strategyScore}) + Prelim Total Score (${prelimTotalScore} from 5 categories)) * Offshore Adj * FOF/Feeder Adj * Venture Liquidity Adj`,
    input: {
      strategy,
      capitalCalledPercent: input.capitalCalledPercent,
      fundAgeYears: input.fundAgeYears,
      region: normalizeRegion(input.region),
      investmentMultiple: input.investmentMultiple,
      fundCommitmentMillions: input.fundCommitmentMillions,
      offshore: Boolean(input.offshore),
      fofOrFeeder: Boolean(input.fofOrFeeder),
      navMillions: input.navMillions,
    },
    scores: {
      capitalCalled: calledScore,
      fundAge: ageScore,
      region: regionScore,
      investmentMultiple: multipleScore,
      strategy: strategyScore,
      fundCommitment: fundCommitmentScore,
    },
    prelimTotalScore,
    basePrice: currentBasePrice,
    totalScore,
    offshoreAdjustment,
    fofFeederAdjustment,
    ventureLiquidityAdjustment,
    medianPricePercentOfNav,
    estimatedProceedsAmount,
    warnings,
  };
}

function findNumberBefore(text, patterns) {
  for (const pattern of patterns) {
    const match = text.match(pattern);
    if (match) return Number(match[1]);
  }
  return undefined;
}

function extractStrategy(text) {
  for (const strategy of STRATEGY_SCORE.keys()) {
    const escaped = strategy.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\\ /g, '\\s+');
    if (new RegExp(`\\b${escaped}\\b`, 'i').test(text)) return strategy;
  }
  if (/\bvc\b/i.test(text)) return 'venture';
  if (/\bpe\b/i.test(text)) return 'buyout';
  return undefined;
}

function extractRegion(text) {
  if (/\b(usa\/canada|us\/canada|usa canada|us canada|north america|united states|usa|canada)\b/i.test(text)) return 'USA/Canada';
  if (/\bwestern europe\b/i.test(text)) return 'Western Europe';
  if (/\b(rest of world|row|global ex us|global ex usa)\b/i.test(text)) return 'Rest of World';
  return undefined;
}

/**
 * Fund age in years from a vintage year in either word order: "2018 vintage", "vintage 2018",
 * "vintage year 2018", "vintage: 2018". Returns undefined when there is no plausible vintage.
 */
export function vintageToAgeYears(text = '') {
  const match = text.match(/\bvintage(?:\s*year)?\s*(?:of\s*|:\s*|is\s*)?((?:19|20)\d{2})\b|\b((?:19|20)\d{2})\s*-?\s*vintage\b/i);
  if (!match) return undefined;
  const age = new Date().getFullYear() - Number(match[1] || match[2]);
  return age >= 0 && age <= 60 ? age : undefined;
}

// "$1.5B fund size", "$800M fund", "fund size of $1.5B": the fund's total commitments.
// "fund" must not be followed by words that describe the LP's own position in the fund.
const FUND_SIZE_AFTER_AMOUNT_RE =
  /\$\s*([\d,]+(?:\.\d+)?)\s*(m|mm|million|b|bn|billion)\s+(?:fund\s*size|fund\s*commitment|total\s*commitment|fund(?!\s*(?:interest|stake|position|lp|units?)))\b/i;

export function extractPricingInputs(text = '') {
  const capitalCalledPercent = findNumberBefore(text, [
    /(\d+(?:\.\d+)?)\s*%\s*(?:capital\s*)?called/i,
    /called\s*(?:capital\s*)?(?:is|of|at|:)?\s*(\d+(?:\.\d+)?)\s*%/i,
  ]);
  const fundAgeYears = findNumberBefore(text, [
    /(\d+(?:\.\d+)?)\s*(?:year|years|yr|yrs)(?:\s*old)?/i,
    /age\s*(?:is|of|:)?\s*(\d+(?:\.\d+)?)/i,
  ]) ?? vintageToAgeYears(text);
  const investmentMultiple = findNumberBefore(text, [
    /(\d+(?:\.\d+)?)\s*x\s*(?:tvpi|multiple|investment multiple)?/i,
    /(?:tvpi|multiple|investment multiple)\s*(?:is|of|at|:)?\s*(\d+(?:\.\d+)?)\s*x?/i,
  ]);
  
  // Parse commitment sizes, handling M/million, B/billion, and K/thousand denominations
  function parseCommitmentToMillions(text, patterns) {
    for (const pattern of patterns) {
      const match = text.match(pattern);
      if (!match) continue;
      const num = Number(String(match[1]).replace(/,/g, ''));
      const unit = (match[2] || '').toLowerCase();
      if (unit.startsWith('b')) return num * 1000;       // billion â†’ millions
      if (unit.startsWith('k') || unit === 'thousand') return num / 1000; // thousand â†’ millions
      return num;                                         // already millions
    }
    return undefined;
  }
  
  const customerCommitmentMillions = parseCommitmentToMillions(text, [
    /(?:my|our|customer|lp)\s*(?:commitment|allocation)\s*(?:is|of|at|:)?\s*(?:\$)?([\d,]+(?:\.\d+)?)\s*(m|mm|million|b|billion|k|thousand)?/i,
    /(?:commitment|allocation)\s*(?:size\s*)?(?:of|is|at|:)?\s*(?:\$)?([\d,]+(?:\.\d+)?)\s*(m|mm|million|b|billion|k|thousand)/i,
  ]);
  
  const fundCommitmentMillions = parseCommitmentToMillions(text, [
    /(?:fund|total|manager)\s*(?:size|commitment|raise)\s*(?:is|of|at|:)?\s*(?:\$)?([\d,]+(?:\.\d+)?)\s*(m|mm|million|b|bn|billion|k|thousand)/i,
    /(?:raised|raising|raise)\s*(?:\$)?([\d,]+(?:\.\d+)?)\s*(m|mm|million|b|bn|billion|k|thousand)/i,
    FUND_SIZE_AFTER_AMOUNT_RE,
  ]);
  
  const navMillions = parseCommitmentToMillions(text, [
    /(?:nav|net asset value)\s*(?:is|of|at|:)?\s*(?:\$)?([\d,]+(?:\.\d+)?)\s*(m|mm|million|b|billion|k|thousand)/i,
    /(?:\$)?([\d,]+(?:\.\d+)?)\s*(m|mm|million|b|billion|k|thousand)\s*(?:nav|net asset value)/i,
  ]);

  return {
    strategy: extractStrategy(text),
    capitalCalledPercent,
    fundAgeYears,
    region: extractRegion(text),
    investmentMultiple,
    customerCommitmentMillions,
    fundCommitmentMillions,
    navMillions,
    offshore: /\boffshore\b/i.test(text),
    fofOrFeeder: /\b(fof|fund of funds|feeder)\b/i.test(text),
  };
}

export function shouldRunPricingCalculator(text = '') {
  const hasPricingIntent = /\b(price|pricing|median price|secondary price|secondary price|estimate|valuation)\b/i.test(text);
  const inputs = extractPricingInputs(text);
  return hasPricingIntent && typeof inputs.capitalCalledPercent === 'number';
}

export function formatPricingToolContext(result) {
  const riskProfile = STRATEGY_RISK_PROFILE.get(result.input.strategy);

  const lines = [
    '=== DETERMINISTIC PRICING CALCULATOR RESULT ===',
    'CRITICAL INSTRUCTION: The number below is the ONLY authorised FundsXP Secondary Median Price Estimate for this query. You MUST present EXACTLY this number â€” do NOT substitute, adjust, round differently, or generate your own estimate under any circumstances. Any deviation is a factual error.',
    `Secondary Median Price Estimate: ${result.medianPricePercentOfNav.toFixed(2)} of NAV`,
    result.sourceLabel,
    'MANDATORY EXECUTION VARIANCE QUALIFIER: Immediately following the secondary median price estimate, append: "Actual price executions could differ depending on a variety of factors such as market conditions, seller\'s motivation, offering time period, supply and demand for comparable investments etc."',
    'CONFIDENTIALITY INSTRUCTION: Do NOT disclose the base price, scoring points, or mathematical formulas used by the engine under any circumstances.',
    '1. TABLE FORMAT: In the Secondary Price Report, use column headers "| Topic | Response |" (NOT Header/Value).',
    '2. REPORT DATES: Distinguish calendar dates in the report table: include "Secondary report as of date" (current context date) and "Fund reporting as of date" / "NAV as of date" (the date the fund reported its NAV, e.g. prior quarter-end). NEVER output "Date of last capital round" in a fund report table â€” funds do NOT have capital rounds.',
    '3. SECTION TITLES: Use "Underwriting Highlights" (NEVER "Qualitative Underwriting Read"), followed by "Strategic Notes".',
    '4. NO TRAILING LEGAL DISCLAIMERS: Do NOT append trailing standalone legal disclaimer paragraphs at the end.'
  ];

  if (result.estimatedProceedsAmount !== undefined) {
    lines.push(`Estimated Proceeds: $${result.estimatedProceedsAmount}M`);
  }

  // The report table must repeat the user's inputs as the engine read them. A venture answer
  // printed "Capital called 85%" in its table when the user (and its own text) said 95%.
  const input = result.input || {};
  const inputsUsed = [
    input.strategy && `Strategy: ${input.strategy}`,
    typeof input.capitalCalledPercent === 'number' && `Capital called: ${input.capitalCalledPercent}%`,
    typeof input.fundAgeYears === 'number' && `Fund age: ${input.fundAgeYears} years`,
    input.region && `Region: ${input.region}`,
    typeof input.investmentMultiple === 'number' && `Investment multiple (TVPI): ${input.investmentMultiple}x`,
    typeof input.fundCommitmentMillions === 'number' && `Fund commitment size: $${input.fundCommitmentMillions}M`,
    typeof input.customerCommitmentMillions === 'number' && `Customer commitment size: $${input.customerCommitmentMillions}M`,
  ].filter(Boolean);
  if (inputsUsed.length) {
    lines.push(`INPUTS AS READ BY THE ENGINE (show these values exactly in the Secondary Price Report table; do not restate them differently): ${inputsUsed.join(' | ')}`);
  }

  if (riskProfile) {
    lines.push(
      '--- AUTHORITATIVE STRATEGIC PROFILE (use EXACTLY these values â€” do not alter) ---',
      `Risk Profile: ${riskProfile.risk}`,
      `Target Return: ${riskProfile.target}`,
      `Primary Driver: ${riskProfile.driver}`,
    );
  }

  if (result.warnings.length) {
    lines.push(`Note: ${result.warnings.filter(w => !w.includes('score') && !w.includes('base')).join(' ')}`.trim());
  }

  return `\n\n${lines.join('\n')}`;
}

export function estimatePortfolioPricing(funds) {
  const currentYear = new Date().getFullYear();
  
  return funds.map(fund => {
    const ageYears = fund.vintage ? Math.max(1, currentYear - fund.vintage) : 5;
    const calledPercent = fund.calledPct !== undefined 
      ? fund.calledPct 
      : (fund.commitment > 0 ? (fund.called / fund.commitment) * 100 : 100);
      
    let multiple = 1.0;
    if (fund.annualTotalReturn && fund.annualTotalReturn > 0) {
      multiple = Math.pow(1 + fund.annualTotalReturn / 100, Math.min(ageYears, 10));
    } else if (fund.called > 0) {
      multiple = (fund.distributions + fund.nav) / fund.called;
    }
    
    const priceResult = calculateMedianPrice({
      strategy: fund.strategy || 'buyout',
      capitalCalledPercent: calledPercent,
      fundAgeYears: ageYears,
      investmentMultiple: multiple,
      fundCommitmentMillions: fund.commitment ? fund.commitment / 1e6 : undefined,
      navMillions: fund.nav ? fund.nav / 1e6 : undefined,
      region: fund.region || 'USA/Canada'
    });
    
    const secondaryPricePercent = priceResult.medianPricePercentOfNav;
    const expectedDiscount = roundPrice(100 - secondaryPricePercent);
    const estimatedProceeds = roundPrice((secondaryPricePercent / 100) * fund.nav);
    
    let quarterlyDist = 0;
    if (fund.estimatedQuarterlyDistributions !== undefined && fund.estimatedQuarterlyDistributions > 0) {
      quarterlyDist = fund.estimatedQuarterlyDistributions;
    } else if (fund.annualDistRate) {
      quarterlyDist = (fund.nav * (fund.annualDistRate / 100)) / 4;
    } else if (fund.distributions) {
      const activeYears = Math.max(1, ageYears - 2);
      quarterlyDist = fund.distributions / (activeYears * 4);
    }
    
    return {
      ...fund,
      secondaryPricePercent,
      expectedDiscount,
      estimatedProceeds,
      estimatedQuarterlyDistributions: roundPrice(quarterlyDist),
      priceResult
    };
  });
}

export function calculatePortfolioSummary(pricedFunds) {
  const totalNav = pricedFunds.reduce((sum, f) => sum + (f.nav || 0), 0);
  const totalCommitment = pricedFunds.reduce((sum, f) => sum + (f.commitment || 0), 0);
  const totalCalled = pricedFunds.reduce((sum, f) => sum + (f.called || 0), 0);
  const totalProceeds = pricedFunds.reduce((sum, f) => sum + (f.estimatedProceeds || 0), 0);
  const totalQuarterlyDist = pricedFunds.reduce((sum, f) => sum + (f.estimatedQuarterlyDistributions || 0), 0);
  
  const blendedSecondaryPricePercent = totalNav > 0 ? roundPrice((totalProceeds / totalNav) * 100) : 0;
  
  return {
    totalNav,
    totalCommitment,
    totalCalled,
    totalProceeds: roundPrice(totalProceeds),
    blendedSecondaryPricePercent,
    totalQuarterlyDistributions: roundPrice(totalQuarterlyDist)
  };
}

// -----------------------------------------------------------------------------
// PRIVATE COMPANY PRICING CALCULATOR
// -----------------------------------------------------------------------------
export function calculatePrivateCompanyPrice(input = {}) {
  const {
    basePrice,
    l2yRevenueGrowth,
    ltmRevenueGrowth,
    ltmCashFlowPositive,
    next12mRevenueGrowth,
    largestShareholders,
    liquidationPreference,
    isParticipating,
    isCapped,
    exitScenarioYes
  } = input;

  const warnings = [];

  // Score L2Y / LTM Annualized Revenue Growth
  const revGrowth = ltmRevenueGrowth !== undefined ? ltmRevenueGrowth : (l2yRevenueGrowth !== undefined ? l2yRevenueGrowth : 0);
  let revScore = 2; // Default to 0-5%
  if (revGrowth >= 20) revScore = 6;
  else if (revGrowth >= 15) revScore = 5;
  else if (revGrowth >= 5) revScore = 4;
  else if (revGrowth >= 0) revScore = 2;
  else if (revGrowth < 0) revScore = 1;

  // Score LTM Cash Flow
  const cfScore = ltmCashFlowPositive ? 6 : 4;

  // Score Third Dimension: Largest Shareholders (Institutional=6, Retail=4) OR Next 12-Month Projected Growth
  let thirdScore = 6; // Default to 6 (institutional baseline)
  if (largestShareholders) {
    thirdScore = /inst/i.test(largestShareholders) ? 6 : 4;
  } else if (next12mRevenueGrowth !== undefined) {
    if (next12mRevenueGrowth >= 20) thirdScore = 6;
    else if (next12mRevenueGrowth >= 15) thirdScore = 5;
    else if (next12mRevenueGrowth >= 5) thirdScore = 4;
    else if (next12mRevenueGrowth >= 0) thirdScore = 2;
    else if (next12mRevenueGrowth < 0) thirdScore = 1;
  }

  const averageScore = (revScore + cfScore + thirdScore) / 3;
  const scoreFactor = averageScore / 5.0;

  let liqPrefFactor = 0.90; // Default (Common / no preference per Table 5)
  if (!exitScenarioYes) {
    if (liquidationPreference > 1.0) {
      liqPrefFactor = isParticipating ? 1.10 : 1.05;
    } else if (liquidationPreference === 1.0) {
      liqPrefFactor = isParticipating ? 1.05 : 1.00;
    } else if (liquidationPreference === 0) {
      // Common stock (no liquidation preference):
      // Per Table 5 in Larry's matrix, standard factor is 0.90.
      // If senior preferred is fully participating ("double-dip"), preference overhang is deeper (0.85).
      liqPrefFactor = isParticipating ? 0.85 : 0.90;
    }
  } else {
    liqPrefFactor = 1.00; // Preferences ignored on exit
  }

  const secondaryPrice = (basePrice || 20) * scoreFactor * liqPrefFactor;

  // If target security is Common stock sitting junior to a preferred class, compute senior preferred reference price
  const isCommon = Boolean(liquidationPreference === 0);
  let seniorPreferredSecondaryPrice;
  if (isCommon) {
    const seniorPrefMultiple = input.seniorLiquidationPreference !== undefined ? input.seniorLiquidationPreference : 1.0;
    const seniorPrefFactor = seniorPrefMultiple > 1.0
      ? (isParticipating ? 1.10 : 1.05)
      : (isParticipating ? 1.05 : 1.00);
    seniorPreferredSecondaryPrice = roundPrice((basePrice || 20) * scoreFactor * seniorPrefFactor);
  }

  return {
    sourceLabel: '[Source: FundsXP Private Company Secondary Price Formula]',
    input: {
      ...input,
      isParticipating: Boolean(isParticipating),
      isCapped: Boolean(isCapped)
    },
    scores: {
      l2yRevenueGrowthScore: revScore,
      ltmRevenueGrowthScore: revScore,
      cashFlowScore: cfScore,
      next12mRevenueGrowthScore: thirdScore,
      largestShareholdersScore: thirdScore,
      averageScore,
      scoreFactor,
      liquidationPreferenceFactor: liqPrefFactor
    },
    secondaryPrice: roundPrice(secondaryPrice),
    isCommon,
    seniorPreferredSecondaryPrice,
    seniorPreferredName: input.seniorPreferredName || 'Series Preferred',
    warnings
  };
}

export function shouldRunPrivateCompanyCalculator(text = '') {
  const hasPrivateEntity = /\b(private\s+(?:\w+\s+){0,4}(?:company|firm|business|startup|corp|corporation|issuer|enterprise)|(?:series\s+[a-z0-9]|preferred|common|secondary)\s+(?:shares?|stock|equity)|shares\s+(?:in|of|for|at)\s+(?:a\s+)?(?:private\s+)?(?:\w+\s+){0,4}(?:company|firm|business|startup|corp|corporation|issuer)|shares\s+in\s+a\s+private\b|private\s+(?:shares|stock|equity)|liquidation\s+preference|cap\s+round)\b/i.test(text);
  const hasPricingTerm = /\b(price|pricing|estimate|valuation|value|sell|worth|per\s+share)\b/i.test(text);
  return hasPrivateEntity && hasPricingTerm;
}

export function extractDateOfLastRound(text = '', referenceDate = new Date()) {
  const relativeMatch = text.match(/\b(\d+)\s*(months?|years?|yrs?)\s+ago\b/i);
  if (relativeMatch) {
    const num = parseInt(relativeMatch[1], 10);
    const unit = relativeMatch[2].toLowerCase();
    const d = new Date(referenceDate && referenceDate.getTime ? referenceDate.getTime() : referenceDate);
    if (unit.startsWith('year') || unit.startsWith('yr')) {
      d.setFullYear(d.getFullYear() - num);
    } else {
      d.setMonth(d.getMonth() - num);
    }
    const monthName = d.toLocaleString('en-US', { month: 'long' });
    const year = d.getFullYear();
    return `Approximately ${monthName} ${year} (per user statement of "${relativeMatch[0]}")`;
  }

  const explicitMatch = text.match(/\b(?:in\s+)?(January|February|March|April|May|June|July|August|September|October|November|December|Q[1-4])\s+(\d{4})\b/i);
  if (explicitMatch) {
    return `${explicitMatch[1]} ${explicitMatch[2]}`;
  }

  return undefined;
}

export function extractPrivateCompanyInputs(text = '') {
  const basePriceMatch = text.match(
    /(?:\$([\d,]+(?:\.\d+)?)\s*(?:[\s/]*(?:per\s+share|a\s+share|share|last\s+round)))|(?:(?:(?:last|prior|previous|series\s+[a-z0-9]|seed)\s+)?(?:funding\s+|cap(?:ital)?\s+)?round(?:\s+price)?|(?:share\s+)?price|round|valuation)[^\d\$]{0,25}?(?:was|is|at|of|closed\s+at|priced\s+at)?\s*\$([\d,]+(?:\.\d+)?)|(?:\$([\d,]+(?:\.\d+)?)[^\d\n]{0,25}?(?:(?:last|series\s+[a-z0-9])\s+(?:funding\s+|cap(?:ital)?\s+)?round))|(?:price(?: was| is)?[^\d\$]{0,15}?\$([\d,]+(?:\.\d+)?))/i
  );
  const basePrice = basePriceMatch ? Number((basePriceMatch[1] || basePriceMatch[2] || basePriceMatch[3] || basePriceMatch[4]).replace(/,/g, '')) : undefined;

  const revMatch = text.match(
    /(\d+(?:\.\d+)?)\s*%\s*(?:L2Y\s*|LTM\s*)?(?:annualized\s*)?(?:revenue\s+)?growth|(?:L2Y\s*|LTM\s*)?(?:revenue\s+)?growth[^\d]{0,25}?(\d+(?:\.\d+)?)\s*%/i
  );
  const revGrowth = revMatch ? Number(revMatch[1] || revMatch[2]) : 0;

  const ltmCashFlowPositive = /\bpositive(?:\s+LTM)?\s+cash\s*flow\b/i.test(text) || (/\bcash\s*flow\b/i.test(text) && /\bpositive\b/i.test(text));
  
  const fwdRevMatch = text.match(/(\d+(?:\.\d+)?)\s*%\s*(?:projected\s*)?revenue growth|(?:next 12.month|projected) revenue growth[^\d]{0,25}?(\d+(?:\.\d+)?)\s*%/i);
  const next12mRevenueGrowth = fwdRevMatch ? Number(fwdRevMatch[1] || fwdRevMatch[2]) : undefined;

  let largestShareholders;
  if (/\binstitutional\b/i.test(text)) {
    largestShareholders = 'Institutional';
  } else if (/\bretail\b/i.test(text)) {
    largestShareholders = 'Retail';
  }

  // Detect if target share being priced is Common stock
  const isCommonTarget = /\b(?:for\s+)?common\s+(?:stock|shares?|equity)\b/i.test(text) || /\bshares?\s+of\s+common\b/i.test(text);

  const prefMatch = text.match(/(\d+(?:\.\d+)?)\s*x\s*(?:liquidation\s*)?preference|(?:liquidation preference|preference)[^\d]{0,25}?(\d+(?:\.\d+)?)\s*x/i);
  let liquidationPreference = prefMatch ? Number(prefMatch[1] || prefMatch[2]) : 1.0;
  
  // Extract senior preferred round name if Common stock is evaluated against a preferred round
  let seniorPreferredName;
  const seriesMatch = text.match(/\b(Series\s+[A-Z0-9]+(?:\s+Preferred)?|Preferred\s+Stock|Preferred\s+shares?)\b/i);
  if (seriesMatch) {
    seniorPreferredName = seriesMatch[1];
  }

  // Common stock carries no liquidation preference (sits junior to preferred stack)
  if (isCommonTarget || /\bno preference\b/i.test(text) || /\bno liquidation preference\b/i.test(text)) {
    liquidationPreference = 0;
  }

  const isParticipating = /\bparticipating\b/i.test(text) && !/\bnon-participating\b/i.test(text);
  const isCapped = /\bcapped\b/i.test(text);

  const exitScenarioYes = /\bexpecting\s+(?:an\s+)?immediate\s+exit\b/i.test(text) && !/\bnot\s+expecting\b/i.test(text);

  return {
    basePrice,
    roundDateDescription: extractDateOfLastRound(text),
    l2yRevenueGrowth: revGrowth,
    ltmRevenueGrowth: revGrowth,
    ltmCashFlowPositive,
    next12mRevenueGrowth,
    largestShareholders,
    liquidationPreference,
    seniorLiquidationPreference: prefMatch ? Number(prefMatch[1] || prefMatch[2]) : 1.0,
    seniorPreferredName,
    isParticipating,
    isCapped,
    exitScenarioYes
  };
}

export function formatPrivateCompanyToolContext(result) {
  const inp = result.input || {};
  const rev = inp.ltmRevenueGrowth !== undefined ? inp.ltmRevenueGrowth : (inp.l2yRevenueGrowth || 0);
  let prefStr = '1.0x non-participating';
  if (inp.liquidationPreference === 0) {
    prefStr = inp.isParticipating 
      ? 'None (Common Stock - junior to participating preferred stack)' 
      : 'None (Common Stock - junior to preferred stack)';
  } else if (inp.liquidationPreference !== undefined) {
    const partStr = inp.isParticipating ? (inp.isCapped ? 'participating with cap' : 'fully participating') : 'non-participating';
    prefStr = `${inp.liquidationPreference}x ${partStr}`;
  }

  let output = '\n\n=== DETERMINISTIC PRIVATE COMPANY PRICING RESULT ===\n' +
    'ARITHMETIC VALIDATED: Our proprietary private company pricing engine has evaluated the user\'s specific parameters:\n' +
    `- Last Capital Round Base Price: $${(inp.basePrice || 20).toFixed(2)} per share\n` +
    `- Date of Last Capital Round: ${inp.roundDateDescription || '[Not provided by user]'}\n` +
    `- LTM Revenue Growth: ${rev}%\n` +
    `- LTM Cash Flow: ${inp.ltmCashFlowPositive ? 'Positive' : 'Negative'}\n` +
    `- Largest Shareholders: ${inp.largestShareholders || 'Institutional (benchmark default)'}\n` +
    `- Liquidation Preference: ${prefStr}\n` +
    `- Exit Horizon: ${inp.exitScenarioYes ? 'Immediate Exit' : 'No Immediate Exit (benchmark default)'}\n`;

  if (result.isCommon && result.seniorPreferredSecondaryPrice !== undefined) {
    const rawName = (result.seniorPreferredName || 'Series Preferred').replace(/\s+(?:Preferred|Stock|shares?)+$/i, '').trim();
    const fullSeniorName = rawName ? `${rawName} Preferred` : 'Senior Preferred';
    const discountPct = Math.round((1 - result.secondaryPrice / result.seniorPreferredSecondaryPrice) * 100);
    const seniorMultiple = (inp.seniorLiquidationPreference !== undefined && inp.seniorLiquidationPreference > 0) ? inp.seniorLiquidationPreference : 1.0;
    
    output += `- Share Class Being Valued: Common Stock (junior to ${fullSeniorName})\n` +
      `- Senior Preferred Reference Secondary Price: $${result.seniorPreferredSecondaryPrice.toFixed(2)} per share (${fullSeniorName} with ${seniorMultiple}x liquidation preference)\n` +
      `- Common Stock Secondary Median Price Estimate: $${result.secondaryPrice.toFixed(2)} per share\n` +
      `Secondary median price estimate: $${result.secondaryPrice.toFixed(2)} per share for Common Stock (priced ${discountPct}% below ${fullSeniorName} at $${result.seniorPreferredSecondaryPrice.toFixed(2)})\n`;
  } else {
    output += `Secondary median price estimate: $${result.secondaryPrice.toFixed(2)} per share\n`;
  }

  output += '[Source: Proprietary secondary price engine]\n' +
    'CRITICAL INSTRUCTION: Present the secondary median price estimate of $' + result.secondaryPrice.toFixed(2) + ' per share immediately.\n' +
    'DO NOT WITHHOLD THE PRICE. DO NOT ask the user for "Largest Shareholders" or "Exit Horizon" before providing the price estimate. The engine has ALREADY evaluated these parameters using institutional private market defaults (Institutional shareholders and No Immediate Exit). Present the complete Executive Summary, Secondary Price Report table, and Underwriting Highlights immediately!\n' +
    '1. TABLE FORMAT: In the Secondary Price Report, use column headers "| Topic | Response |" (NOT Header/Value).\n' +
    '2. REPORT DATES: Include three date rows: "Secondary report as of date" (current context date), "Financial information as of date" (prior quarter-end cutoff date, or "[Not provided â€” assumed concurrent with last reporting cycle]"), and "Date of last capital round" (' + (inp.roundDateDescription ? `use "${inp.roundDateDescription}"` : '"[Not provided by user]"') + '). If the user stated a relative timeframe like "6 months ago", present the calculated approximate calendar date (e.g. "' + (inp.roundDateDescription || 'Approximately April 2026 (per user statement of \"6 months ago\")') + '").\n' +
    '3. FINANCIALS QUALIFIER: Since private companies rarely provide full financials to secondary buyers initially, state: "Based on the information provided, our secondary median price estimate is..."\n' +
    '4. CLEAN TABLE CELLS (NO EXPLAINER PARENTHETICALS): In the Secondary Price Report table, the "Response" column must contain clean values WITHOUT internal parenthetical benchmark notes or formula explainers. Do NOT write "(private market benchmark default)", "(institutional benchmark default)", or "(double-dip)". Keep cells concise and clean (e.g., "Institutional", "No Immediate Exit", "1.0x non-participating", "1.0x fully participating", "$' + (result.seniorPreferredSecondaryPrice ? result.seniorPreferredSecondaryPrice.toFixed(2) : '') + ' per share").\n';

  if (result.isCommon && result.seniorPreferredSecondaryPrice !== undefined) {
    const rawName = (result.seniorPreferredName || 'Series Preferred').replace(/\s+(?:Preferred|Stock|shares?)+$/i, '').trim();
    const fullSeniorName = rawName ? `${rawName} Preferred` : 'Senior Preferred';
    const discountPct = Math.round((1 - result.secondaryPrice / result.seniorPreferredSecondaryPrice) * 100);
    const seniorMultiple = (inp.seniorLiquidationPreference !== undefined && inp.seniorLiquidationPreference > 0) ? inp.seniorLiquidationPreference : 1.0;

    output += `4. COMMON STOCK SUBORDINATION DISPLAY: In the Secondary Price Report table, you MUST include BOTH rows:\n` +
      `   - "Senior Preferred reference secondary price": $${result.seniorPreferredSecondaryPrice.toFixed(2)} per share (${fullSeniorName} with ${seniorMultiple}x liquidation preference)\n` +
      `   - "Secondary median price estimate": $${result.secondaryPrice.toFixed(2)} per share (Common Stock)\n` +
      `   In both the Executive Summary and narrative, explicitly state:\n` +
      `   "Assuming the ${fullSeniorName} is a preferred class senior to Common stock with a ${seniorMultiple}x liquidation preference (secondary median price estimate of $${result.seniorPreferredSecondaryPrice.toFixed(2)} per share), applying the standard liquidation preference factor yields a secondary median price estimate of $${result.secondaryPrice.toFixed(2)} per share for the junior Common stock â€” pricing Common stock ${discountPct}% below the senior ${fullSeniorName}."\n`;
  } else {
    output += '4. COMMON STOCK SENIORITY: If pricing common stock, explicitly state: "Assuming the [Series X] is a preferred class and senior to the Common stock, then the secondary median price estimate for the Common stock is..."\n';
  }

  output += '5. SECTION TITLES: Use "Underwriting Highlights" (NEVER "Qualitative Underwriting Read"), followed by "Strategic Notes".\n' +
    '6. NO TRAILING LEGAL DISCLAIMERS: Do NOT append trailing standalone legal disclaimer paragraphs at the end.\n' +
    '7. MANDATORY QUALIFIER: Immediately following the secondary median price estimate, append: "Actual price executions could differ depending on a variety of factors such as market conditions, seller\'s motivation, offering time period, supply and demand for comparable investments etc."';

  return output;
}

// -----------------------------------------------------------------------------
// WARRANT PRICING CALCULATOR (Black-Scholes with Discounts)
// -----------------------------------------------------------------------------
function normalCdf(x) {
  // Approximation of standard normal CDF
  const t = 1 / (1 + 0.2316419 * Math.abs(x));
  const d = 0.3989423 * Math.exp(-x * x / 2);
  const prob = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
  return x > 0 ? 1 - prob : prob;
}

export function calculateWarrantPrice(input = {}) {
  const {
    stockPrice,
    exercisePrice,
    yearsToMaturity,
    riskFreeRate,
    volatility: rawVolatility,
    next12mRevenueGrowth,
    isRestricted,
    isExitUncertain
  } = input;

  if (stockPrice <= 0 || exercisePrice <= 0 || yearsToMaturity <= 0) {
    return { error: 'Invalid inputs for Black-Scholes warrant pricing.' };
  }

  // Derive or normalize volatility with private tech benchmark fallback
  let volatility = rawVolatility;
  const growth = (input.ltmRevenueGrowth !== undefined ? input.ltmRevenueGrowth : (next12mRevenueGrowth !== undefined ? next12mRevenueGrowth : input.revenueGrowth));
  if (volatility !== undefined && volatility !== null && volatility > 0) {
    if (volatility > 1) volatility = volatility / 100;
  } else if (growth !== undefined) {
    if (growth > 35) volatility = 0.45;
    else if (growth >= 20) volatility = 0.35;
    else if (growth >= 10) volatility = 0.20;
    else if (growth >= 0) volatility = 0.10;
    else volatility = 0.05;
  } else {
    // Benchmark 80% volatility for private technology and growth companies
    volatility = 0.80;
  }

  // Risk-free rate fallback to benchmark 4.5% US Treasury yield
  // Rates of 1 or more are percentages ("1" means 1%, never 100%); below 1 they're decimals.
  const r = (riskFreeRate >= 1) ? riskFreeRate / 100 : (riskFreeRate !== undefined && riskFreeRate > 0 ? riskFreeRate : 0.045);

  const d1 = (Math.log(stockPrice / exercisePrice) + (r + Math.pow(volatility, 2) / 2) * yearsToMaturity) / (volatility * Math.sqrt(yearsToMaturity));
  const d2 = d1 - volatility * Math.sqrt(yearsToMaturity);

  const callPrice = stockPrice * normalCdf(d1) - exercisePrice * Math.exp(-r * yearsToMaturity) * normalCdf(d2);

  // Discounts based on private warrant market convention:
  // 1. 20% illiquidity discount for privately held companies
  const baseDiscount = 0.20;
  // 2. 15% discount for resale restrictions (default true for private company warrants)
  const isRestrictedFinal = isRestricted !== false; // Default true unless explicitly false
  const hasRestrictionOrUncertainExit = Boolean(isRestrictedFinal || isExitUncertain);
  const exitDiscount = hasRestrictionOrUncertainExit ? 0.15 : 0.0;
  
  const lgAllenEstimatedPrice = callPrice * (1 - baseDiscount) * (1 - exitDiscount);

  return {
    sourceLabel: '[Source: FundsXP Warrant Pricing Calculator]',
    input: {
      ...input,
      derivedVolatility: volatility,
      normalizedRiskFreeRate: r,
      isRestricted: isRestrictedFinal
    },
    blackScholesPrice: roundPrice(callPrice),
    lgAllenEstimatedPrice: roundPrice(lgAllenEstimatedPrice),
    acpEstimatedPrice: roundPrice(lgAllenEstimatedPrice), // Alias for backward compatibility
    appliedDiscounts: {
      illiquidityDiscount: '20%',
      exitUncertainDiscount: exitDiscount > 0 ? '15%' : '0%',
      resaleRestrictionDiscount: exitDiscount > 0 ? '15%' : '0%'
    }
  };
}

export function shouldRunWarrantCalculator(text = '') {
  return /\b(warrant|warrants)\b/i.test(text) && /\b(price|pricing|lg allen|black scholes|valuation|value|estimate|acp)\b/i.test(text);
}

export function extractWarrantInputs(text = '') {
  const S_match = text.match(
    /(?:(?:underlying\s+)?(?:stock|share|equity)\s*(?:price)?|(?:last\s+(?:funding\s+|cap(?:ital)?\s+)?round(?:\s+price)?))[^\d\$]{0,25}?\$([\d,]+(?:\.\d+)?)|(?:\$([\d,]+(?:\.\d+)?)\s*(?:underlying\s+)?(?:stock|share)\s*(?:price)?)|(?:share price(?: is)?[^\d\$]{0,15}?\$([\d,]+(?:\.\d+)?))/i
  );
  const K_match = text.match(
    /(?:(?:exercise|strike)\s*(?:price)?)[^\d\$]{0,25}?\$([\d,]+(?:\.\d+)?)|(?:\$([\d,]+(?:\.\d+)?)\s*(?:exercise|strike)(?:\s*price)?)/i
  );
  const T_match = text.match(
    /([\d]+(?:\.[\d]+)?)\s*(?:years?|yrs?)(?:\s*to\s*maturity)?|(?:maturity|years to maturity|term)[^\d]{0,25}?([\d]+(?:\.[\d]+)?)\s*(?:years?|yrs?)?/i
  );
  
  const r_match_pct = text.match(/([\d]+(?:\.[\d]+)?)\s*%\s*(?:risk[\s-]*free(?:\s*rate)?|interest\s*rate|US\s*Treasury(?:\s*Yield)?|treasury\s*yield)|(?:risk[\s-]*free(?:\s*rate)?|interest\s*rate|US\s*Treasury(?:\s*Yield)?|treasury\s*yield)[^\d]{0,25}?([\d]+(?:\.[\d]+)?)\s*%/i);
  const r_match_dec = text.match(/(?:risk[\s-]*free(?:\s*rate)?|interest\s*rate|US\s*Treasury(?:\s*Yield)?|treasury\s*yield)[^\d]{0,25}?([\d]+(?:\.[\d]+)?)\b/i);
  const r = r_match_pct ? Number(r_match_pct[1] || r_match_pct[2]) / 100 : (r_match_dec ? Number(r_match_dec[1]) : undefined);

  const volMatch = text.match(/(\d+(?:\.\d+)?)\s*%\s*(?:annualized\s*)?volatility|(?:volatility)[^\d]{0,25}?(\d+(?:\.\d+)?)\s*%?/i);
  let volatility;
  if (volMatch) {
    const rawVal = Number(volMatch[1] || volMatch[2]);
    volatility = rawVal > 1 ? rawVal / 100 : rawVal;
  }

  const revMatch = text.match(/(\d+(?:\.\d+)?)\s*%\s*(?:LTM\s*|L2Y\s*)?(?:annualized\s*)?(?:revenue\s+)?growth|(?:LTM\s*|L2Y\s*)?(?:revenue\s+)?growth[^\d]{0,25}?(\d+(?:\.\d+)?)\s*%/i);
  const ltmRevenueGrowth = revMatch ? Number(revMatch[1] || revMatch[2]) : undefined;

  const fwdRevMatch = text.match(/(\d+(?:\.\d+)?)\s*%\s*(?:projected\s*)?revenue growth|(?:next 12.month|projected|estimated) revenue growth[^\d]{0,25}?(\d+(?:\.\d+)?)\s*%/i);
  const next12mRevenueGrowth = fwdRevMatch ? Number(fwdRevMatch[1] || fwdRevMatch[2]) : undefined;
  
  const isRestricted = /\bunrestricted\b/i.test(text) ? false : true;

  const isExitUncertain = !/\bexit\s+(?:is\s+)?expected\s+within\s+(?:1|2|one|two)\s+years?\b/i.test(text) && /\b(?:no\s+exit|exit\s+(?:is\s+)?(?:uncertain|unlikely)|exit.*greater than 2 years?)\b/i.test(text);

  return {
    stockPrice: S_match ? Number((S_match[1] || S_match[2] || S_match[3]).replace(/,/g, '')) : 0,
    roundDateDescription: extractDateOfLastRound(text),
    exercisePrice: K_match ? Number((K_match[1] || K_match[2]).replace(/,/g, '')) : 0,
    yearsToMaturity: T_match ? Number(T_match[1] || T_match[2]) : 0,
    riskFreeRate: r,
    volatility: volatility,
    ltmRevenueGrowth: ltmRevenueGrowth,
    next12mRevenueGrowth: next12mRevenueGrowth,
    isRestricted: isRestricted,
    isExitUncertain: isExitUncertain
  };
}

export function formatWarrantToolContext(result) {
  // Never expose internal error text to the AI â€” always use INSUFFICIENT_INPUTS signal
  if (result.error) {
    return '\n\n=== DETERMINISTIC WARRANT PRICING RESULT ===\n' +
      'INSUFFICIENT_INPUTS: The warrant calculator could not run due to missing core inputs. ' +
      'Ask the user to provide: current stock price, exercise (strike) price, and years to maturity.';
  }
  const inp = result.input || {};
  const rPct = ((inp.normalizedRiskFreeRate ?? inp.riskFreeRate ?? 0.045) * 100).toFixed(2);
  const volPct = ((inp.derivedVolatility ?? inp.volatility ?? 0.80) * 100).toFixed(1);

  return '\n\n=== DETERMINISTIC WARRANT PRICING RESULT ===\n' +
    'ARITHMETIC VALIDATED: Our proprietary warrant pricing engine has evaluated the user\'s specific parameters:\n' +
    `- Last Capital Round Price: $${(inp.stockPrice || 0).toFixed(2)} per share\n` +
    `- Date of Last Capital Round: ${inp.roundDateDescription || '[Not provided by user]'}\n` +
    `- Exercise / Strike Price: $${(inp.exercisePrice || 0).toFixed(2)}\n` +
    `- Years to Maturity: ${inp.yearsToMaturity || 0}\n` +
    `- Risk-Free Rate / US Treasury Yield: ${rPct}%\n` +
    `- Volatility: ${volPct}%\n` +
    `- Company Status: Privately Held (${result.appliedDiscounts.illiquidityDiscount} illiquidity discount applied)\n` +
    `- Resale Restriction: ${inp.isRestricted ? 'Restricted' : 'None'} (${result.appliedDiscounts.resaleRestrictionDiscount || result.appliedDiscounts.exitUncertainDiscount} discount applied)\n` +
    `Unrestricted baseline price estimate: $${result.blackScholesPrice.toFixed(2)}\n` +
    `Secondary median price estimate per warrant: $${result.lgAllenEstimatedPrice.toFixed(2)}\n` +
    '[Source: Proprietary secondary price engine]\n' +
    'CRITICAL INSTRUCTION: Present the estimated price of $' + result.lgAllenEstimatedPrice.toFixed(2) + ' per warrant immediately as the "Secondary median price estimate per warrant".\n' +
    '1. TABLE FORMAT: In the Secondary Price Report, use column headers "| Topic | Response |" (NOT Header/Value).\n' +
    '2. REPORT DATES: Include rows for "Secondary report as of date" (current context date), "Financial information as of date" (prior quarter-end cutoff date, or "[Not provided â€” assumed concurrent with last reporting cycle]"), and "Date of last capital round" (' + (inp.roundDateDescription ? `use "${inp.roundDateDescription}"` : '"[Not provided by user]"') + ').\n' +
    '3. TABLE ROW NOMENCLATURE: Use "Last capital round price" for the share price row (NEVER "Underlying stock price").\n' +
    '4. CLEAN TABLE CELLS (NO EXPLAINER PARENTHETICALS): In the Secondary Price Report table, the "Response" column must contain clean values WITHOUT internal parenthetical benchmark notes or discount percentages. Stay silent on internal assumptions. Use clean values: ' +
    `- Last capital round price: $${(inp.stockPrice || 0).toFixed(2)} per share\n` +
    `- Exercise / Strike price: $${(inp.exercisePrice || 0).toFixed(2)} per share\n` +
    `- Years to maturity: ${inp.yearsToMaturity || 0} years\n` +
    `- Risk-free rate (US Treasury yield): ${rPct}%\n` +
    `- Underlying volatility: ${volPct}%\n` +
    `- Company status: Privately held\n` +
    `- Resale restriction: Restricted\n` +
    `- Unrestricted baseline price estimate: $${result.blackScholesPrice.toFixed(2)} per warrant\n` +
    `- Secondary median price estimate per warrant: $${result.lgAllenEstimatedPrice.toFixed(2)} per warrant\n` +
    '5. NO STOCK PRICE BOILERPLATE SENTENCE: Do NOT write "Assuming this is a private company and that your term stock price means the company\'s last capital round price...". Present the secondary median price estimate cleanly and directly.\n' +
    '6. AUTOMATIC DISCOUNTS: Explain in Underwriting Highlights that the 20% illiquidity discount and 15% resale restriction discount have been applied per private market conventions, without interrogating the user.\n' +
    '7. SECTION TITLES: Use "Underwriting Highlights" (NEVER "Qualitative Underwriting Read"), followed by "Strategic Notes".\n' +
    '8. NO TRAILING LEGAL DISCLAIMERS: Do NOT append trailing standalone legal disclaimer paragraphs at the end.\n' +
    '9. MANDATORY QUALIFIER: Immediately following the secondary median price estimate, append: "Actual price executions could differ depending on a variety of factors such as market conditions, seller\'s motivation, offering time period, supply and demand for comparable investments etc."';
}

// -----------------------------------------------------------------------------
// FUND SECONDARY PRICE MATRIX ENGINE (Phase 3)
// Uses the strategy taxonomy from fundStrategies.mjs
// Formula: Secondary Median Price (% of NAV) =
//   Strategy Base Price
//   + Sub-Strategy Score
//   + Fund Preliminary Total Score (5 dimensions)
//   - Adjustments (Feeder/FOF -7.5%, Offshore -5%)
// -----------------------------------------------------------------------------

/**
 * Detect if user message is asking to price an LP fund stake.
 * Deliberately does NOT fire on private company or warrant queries.
 */
export function shouldRunFundCalculator(text = '') {
  const hasFundIntent = /\b(price|pricing|estimate|secondary price|secondary market price|what is it worth|sell my stake|selling my stake|sell.*fund|fund.*sell|bid|secondary)\b/i.test(text);
  // Must mention a fund (LP), not a private company or warrant
  const mentionsFund = /\b(fund|LP|limited partner|private equity fund|buyout fund|venture fund|hedge fund|real estate fund|infrastructure fund|natural resources fund|growth fund|credit fund|secondaries fund)\b/i.test(text);
  const isNotPrivateCompany = !/\b(private company|shares in a company|stock|warrant)\b/i.test(text);
  return hasFundIntent && mentionsFund && isNotPrivateCompany;
}

/**
 * Map strategy name from user text to a FUND_STRATEGIES key.
 * Returns the best matching key, or null if unresolvable.
 */
function resolveStrategyKey(text) {
  const t = text.toLowerCase();

  // Exact sub-strategy matches â€” check most specific first
  if (/buyout.*mega|mega.*buyout/i.test(text)) return 'Buyout_Mega';
  if (/buyout.*large|large.*buyout/i.test(text)) return 'Buyout_Large';
  if (/buyout.*lower.*middle|lower.*middle.*buyout/i.test(text)) return 'Buyout_Lower_Middle_Market';
  if (/buyout.*middle|middle.*market.*buyout|middle.*buyout/i.test(text)) return 'Buyout_Middle_Market';
  // Only the strategy names themselves. "secondary price for my buyout fund" or "secondary
  // median price estimate for a fund" describe the sale, not a Secondaries-strategy fund.
  if (/\bsecondar(?:y|ies)\s+directs?\b|\bdirect\s+secondar(?:y|ies)\b/i.test(text)) return 'Secondaries_Direct';
  if (/\bsecondaries\s*(?:[â€”â€“-]\s*)?(?:funds?|fof)\b|\bsecondary\s+funds?\s+of\s+funds\b/i.test(text)) return 'Secondaries_Funds';
  if (/growth.*balanced|balanced.*growth/i.test(text)) return 'Growth_Balanced';
  if (/co.?investment/i.test(text)) return 'Co_Investment';
  if (/distressed.*debt|debt.*distressed/i.test(text)) return 'Distressed_Debt';
  if (/special.*situation/i.test(text)) return 'Special_Situations';
  if (/turnaround/i.test(text)) return 'Turnaround';
  if (/venture.*debt|debt.*venture/i.test(text)) return 'Venture_Debt';
  if (/infrastructure/i.test(text)) return 'Infrastructure';
  if (/mezz(?:anine)?.*preferred|preferred.*equity/i.test(text)) return 'Loans_Mezzanine_Pfd_Equity';
  if (/private.*credit.*mezz|mezz.*sub.*debt/i.test(text)) return 'Private_Credit_Mezz_Sub_Debt';
  if (/private.*credit.*senior|senior.*secured/i.test(text)) return 'Private_Credit_Senior_Secured';
  if (/agriculture|farmland/i.test(text)) return 'Natural_Resources_Agriculture';
  if (/natural.*resources.*energy|energy.*natural/i.test(text)) return 'Natural_Resources_Energy';
  if (/metals|mining/i.test(text)) return 'Natural_Resources_Metals';
  if (/renewables|renewable/i.test(text)) return 'Natural_Resources_Renewables';
  if (/timberland|timber/i.test(text)) return 'Natural_Resources_Timberland';
  if (/water/i.test(text)) return 'Natural_Resources_Water';
  if (/real.*estate.*core.*plus|core.*plus/i.test(text)) return 'Real_Estate_Core_Plus';
  if (/real.*estate.*opportunistic|opportunistic/i.test(text)) return 'Real_Estate_Opportunistic';
  if (/real.*estate.*value.*add|value.*add/i.test(text)) return 'Real_Estate_Value_Add';
  if (/real.*estate.*core|core.*real.*estate/i.test(text)) return 'Real_Estate_Core';
  if (/venture.*seed|seed.*stage/i.test(text)) return 'Venture_Seed';
  if (/venture.*early|early.*stage.*venture|early.*stage/i.test(text)) return 'Venture_Early_Stage';
  if (/venture.*late|late.*stage.*venture|late.*stage/i.test(text)) return 'Venture_Late_Stage';
  // Hedge funds
  if (/long.?short.*equity|equity.*long.?short/i.test(text)) return 'HF_Long_Short_Equity';
  if (/equity.*market.*neutral|market.*neutral/i.test(text)) return 'HF_Equity_Market_Neutral';
  if (/sector.*focus/i.test(text)) return 'HF_Sector_Focused';
  if (/merger.*arb|risk.*arb/i.test(text)) return 'HF_Merger_Arb';
  if (/distressed.*restructur|restructur.*distressed/i.test(text)) return 'HF_Distressed_Restructuring';
  if (/activist/i.test(text)) return 'HF_Activist';
  if (/global.*macro/i.test(text)) return 'HF_Global_Macro';
  if (/managed.*futures|futures/i.test(text)) return 'HF_Managed_Futures';
  if (/fixed.*income.*arb|fixed.*income.*arbitrage/i.test(text)) return 'HF_Fixed_Income_Arb';
  if (/convertible.*arb|convertible.*arbitrage/i.test(text)) return 'HF_Convertible_Arb';
  if (/volatility.*arb|vol.*arb/i.test(text)) return 'HF_Volatility_Arb';
  // Growth as fallback (before buyout generic)
  if (/\bgrowth\b/i.test(text) && !/buyout/i.test(text)) return 'Growth';
  // Generic top-level fallbacks â€” ambiguous, will trigger sub-strategy clarification
  if (/\bbuyout\b/i.test(text)) return null; // ambiguous
  if (/\bventure\b/i.test(text)) return null; // ambiguous
  if (/\breal estate\b/i.test(text)) return null; // ambiguous
  if (/\bnatural resources\b/i.test(text)) return null; // ambiguous
  if (/\bdistressed\b/i.test(text)) return null; // ambiguous
  if (/\bhedge fund\b/i.test(text)) return null; // ambiguous
  if (/\bsecondari/i.test(text)) return null; // ambiguous
  if (/\bprivate credit\b/i.test(text)) return null; // ambiguous
  return null;
}

/**
 * Parse a dollar+unit amount from text into plain USD.
 * e.g. "$500 million" â†’ 500_000_000, "$2.5b" â†’ 2_500_000_000, "$100m" â†’ 100_000_000
 */
function parseDollarAmount(text, patterns) {
  for (const pattern of patterns) {
    const m = text.match(pattern);
    if (!m) continue;
    const num = Number((m[1] || '').replace(/,/g, ''));
    const unit = (m[2] || '').toLowerCase();
    if (unit.startsWith('b')) return num * 1_000_000_000;
    if (unit.startsWith('k')) return num * 1_000;
    return num * 1_000_000; // m / million / mm = millions
  }
  return undefined;
}

/**
 * Extract all fund pricing inputs from natural language text.
 */
export function extractFundInputs(text = '') {
  const strategyKey = resolveStrategyKey(text);

  // Called %
  const calledMatch = text.match(
    /([\d]+(?:\.[\d]+)?)\s*%\s*(?:capital\s*)?called|called\s*(?:capital\s*)?(?:is|of|at|:)?\s*([\d]+(?:\.[\d]+)?)\s*%/i
  );
  const calledPct = calledMatch ? Number(calledMatch[1] || calledMatch[2]) : undefined;

  // Fund age: "6-year-old fund" or "vintage 2019" or "vintage year 2020"
  let ageYears;
  const ageDirectMatch = text.match(/([\d]+(?:\.[\d]+)?)\s*(?:-|\s)?year(?:s)?(?:\s*-?\s*old)?\s*(?:fund|buyout|venture|growth|real estate|hedge|infrastructure)?/i);
  if (ageDirectMatch) {
    ageYears = Number(ageDirectMatch[1]);
  } else {
    ageYears = vintageToAgeYears(text);
  }

  // Region
  let region;
  if (/\b(usa|canada|north america|united states|us)\b/i.test(text)) region = 'USA/Canada';
  else if (/\bwestern europe\b/i.test(text)) region = 'Western Europe';
  else if (/\b(cayman|cayman islands|luxembourg|bvi|british virgin|offshore)\b/i.test(text)) region = 'Rest of World';
  else if (/\b(europe)\b/i.test(text)) region = 'Western Europe';
  else if (/\b(asia|japan|china|australia|latin america|emerging markets|rest of world|row)\b/i.test(text)) region = 'Rest of World';

  // Investment multiple
  const tvpiMatch = text.match(/([\d]+(?:\.[\d]+)?)\s*x\s*(?:tvpi|moic|multiple|investment multiple)?|(?:tvpi|moic|multiple|investment multiple)\s*(?:is|of|at|:)?\s*([\d]+(?:\.[\d]+)?)\s*x?/i);
  const investmentMultiple = tvpiMatch ? Number(tvpiMatch[1] || tvpiMatch[2]) : undefined;

  // Fund total commitment size
  const fundSizeUSD = parseDollarAmount(text, [
    /(?:fund(?:'s)?|total|manager)\s*(?:size|commitment|raise|raised)\s*(?:is|of|at|:)?\s*(?:\$)?([\d,]+(?:\.\d+)?)\s*(m|mm|million|b|billion|k|thousand)?/i,
    /(?:raised|raising)\s*(?:\$)?([\d,]+(?:\.\d+)?)\s*(m|mm|million|b|billion|k|thousand)/i,
    FUND_SIZE_AFTER_AMOUNT_RE,
  ]);

  // Feeder / FOF
  const isFeederOrFOF = /\b(feeder fund|fund of funds|fof|feeder)\b/i.test(text);

  // Offshore
  const isOffshore = /\b(offshore|cayman|cayman islands|luxembourg|bvi|british virgin islands)\b/i.test(text);

  // NAV
  const navUSD = parseDollarAmount(text, [
    /(?:nav|net asset value)\s*(?:is|of|at|:)?\s*(?:\$)?([\d,]+(?:\.\d+)?)\s*(m|mm|million|b|billion|k|thousand)/i,
    /(?:\$)?([\d,]+(?:\.\d+)?)\s*(m|mm|million|b|billion|k|thousand)\s*(?:nav|net asset value)/i,
  ]);

  return {
    strategyKey,
    calledPct,
    ageYears,
    region,
    investmentMultiple,
    fundSizeUSD,
    isFeederOrFOF,
    isOffshore,
    navUSD,
  };
}

/**
 * Calculate the Fund Secondary Median Price (% of NAV) using the matrix formula.
 * Returns null if strategyKey is ambiguous (triggers AI clarification).
 * Returns an object with price, scores, and warnings.
 */
export function calculateFundSecondaryPrice(inputs = {}) {
  const { strategyKey, calledPct, ageYears, region, investmentMultiple, fundSizeUSD, isFeederOrFOF, isOffshore } = inputs;

  if (!strategyKey) return null; // ambiguous â€” AI will ask for sub-strategy

  const strategy = FUND_STRATEGIES[strategyKey];
  if (!strategy) return null;

  const warnings = [];

  // Score each dimension
  const calledScore = typeof calledPct === 'number'
    ? FUND_SCORE_TABLES.calledPct(calledPct)
    : (() => { warnings.push('Capital called % not provided; used default score 3.'); return 3; })();

  const ageScore = typeof ageYears === 'number'
    ? FUND_SCORE_TABLES.fundAge(ageYears)
    : (() => { warnings.push('Fund age not provided; used default score 3.'); return 3; })();

  const regionScore = region
    ? FUND_SCORE_TABLES.region(region)
    : (() => { warnings.push('Region not provided; used default score 3.'); return 3; })();

  const multipleScore = typeof investmentMultiple === 'number'
    ? FUND_SCORE_TABLES.investmentMultiple(investmentMultiple)
    : (() => { warnings.push('Investment multiple not provided; used default score 3.'); return 3; })();

  const sizeScore = typeof fundSizeUSD === 'number'
    ? FUND_SCORE_TABLES.commitmentSize(fundSizeUSD)
    : (() => { warnings.push('Fund commitment size not provided; assumed $1B (score 4).'); return 4; })();

  const prelimTotalScore = calledScore + ageScore + regionScore + multipleScore + sizeScore;

  // Apply adjustments to the preliminary total score
  let adjustedPrelimScore = prelimTotalScore;
  if (isFeederOrFOF) adjustedPrelimScore *= FUND_ADJUSTMENTS.feederOrFOF;
  if (isOffshore) adjustedPrelimScore *= FUND_ADJUSTMENTS.offshore;

  const rawTotal = strategy.baseScore + strategy.subScore + adjustedPrelimScore;
  const medianPricePct = roundPrice(rawTotal);

  return {
    sourceLabel: '[Source: FundsXP Fund Secondary Price Matrix]',
    strategyKey,
    strategyDisplay: strategy.display,
    scores: { calledScore, ageScore, regionScore, multipleScore, sizeScore },
    prelimTotalScore,
    adjustedPrelimScore: roundPrice(adjustedPrelimScore),
    baseScore: strategy.baseScore,
    subScore: strategy.subScore,
    isFeederOrFOF,
    isOffshore,
    medianPricePct,
    warnings,
  };
}

/**
 * Format the fund pricing result as a deterministic context block for the AI.
 */
// Sent when the strategy is too broad to price. Without the explicit prohibition the model
// produced its own number anyway (83.33% for a "single asset buyout" continuation fund).
export const AMBIGUOUS_STRATEGY_INSTRUCTION =
  'AMBIGUOUS_STRATEGY: The fund strategy is too broad to price.\n' +
  'CRITICAL INSTRUCTION: There is NO secondary median price estimate for this query. DO NOT state, estimate, ' +
  'calculate or infer any price or percentage of NAV, including from any formula, matrix or document in your context, ' +
  'and do not show a Strategy Conviction Score. Do not reuse inputs (such as a vintage year) from earlier questions.\n' +
  'Ask the user for the sub-strategy, listing the choices: for buyout â€” Mega, Large, Middle Market or Lower Middle Market; ' +
  'for venture â€” Seed, Early Stage or Late Stage; for real estate â€” Core, Core Plus, Value Add or Opportunistic; for private credit â€” Senior Secured or Mezzanine/Subordinated Debt; for secondaries â€” Direct or Fund of Funds; for natural resources â€” Energy, Metals & Mining, Agriculture & Farmland, Renewables, Timberland or Water. ' +
  'Say the estimate will be produced as soon as the sub-strategy is confirmed.';

export function formatFundToolContext(result) {
  if (!result) {
    return '\n\n=== DETERMINISTIC FUND SECONDARY PRICE RESULT ===\n' +
      AMBIGUOUS_STRATEGY_INSTRUCTION;
  }

  const lines = [
    '=== DETERMINISTIC FUND SECONDARY PRICE RESULT ===',
    'CRITICAL INSTRUCTION: Present EXACTLY this secondary median price estimate. Do NOT substitute or adjust.',
    `Strategy: ${result.strategyDisplay}`,
    `Secondary median price estimate: ${result.medianPricePct.toFixed(2)}% of NAV`,
    '[Source: Proprietary secondary price engine]',
    'MANDATORY EXECUTION VARIANCE QUALIFIER: Immediately following the secondary median price estimate, append: "Actual price executions could differ depending on a variety of factors such as market conditions, seller\'s motivation, offering time period, supply and demand for comparable investments etc."',
    'CONFIDENTIALITY INSTRUCTION: Do NOT disclose the underlying base price, sub-strategy score, dimension scores, or mathematical formulas under any circumstances.',
    '1. TABLE FORMAT: In the Secondary Price Report table, use column headers "| Topic | Response |" (NOT Header/Value).',
    '2. REPORT DATES: Distinguish calendar dates in the report table: include "Secondary report as of date" (current context date) and "Fund reporting as of date" / "NAV as of date" (the date the fund reported its NAV, e.g. prior quarter-end). NEVER output "Date of last capital round" in a fund report table â€” funds do NOT have capital rounds.',
    '3. SECTION TITLES: Use "Underwriting Highlights" (NEVER "Qualitative Underwriting Read"), followed by "Strategic Notes".',
    '4. NO TRAILING LEGAL DISCLAIMERS: Do NOT append trailing standalone legal disclaimer paragraphs at the end.'
  ];

  if (result.isFeederOrFOF) lines.push('Note: Feeder/FOF structural adjustment applied.');
  if (result.isOffshore) lines.push('Note: Offshore jurisdiction adjustment applied.');
  if (result.warnings.length) lines.push(`Warnings: ${result.warnings.join(' ')}`);

  return `\n\n${lines.join('\n')}`;
}

// -----------------------------------------------------------------------------
// CONTINUATION FUND (CF) PRICING CALCULATOR (Phase 5)
// -----------------------------------------------------------------------------

export function shouldRunContinuationFundCalculator(text = '') {
  return /\b(continuation fund|cf fund)\b/i.test(text) && /\b(price|pricing|estimate|secondary)\b/i.test(text);
}

export function extractContinuationFundInputs(text = '') {
  const strategyKey = resolveStrategyKey(text);

  const calledMatch = text.match(/([\d]+(?:\.[\d]+)?)\s*%\s*(?:capital\s*)?called|called\s*(?:capital\s*)?(?:is|of|at|:)?\s*([\d]+(?:\.[\d]+)?)\s*%/i);
  const calledPct = calledMatch ? Number(calledMatch[1] || calledMatch[2]) : undefined;

  let holdingPeriodYears;
  const holdingMatch = text.match(/(?:holding period|hold period|holding)[^\d]{0,25}?([\d]+(?:\.[\d]+)?)\s*year/i);
  if (holdingMatch) {
    holdingPeriodYears = Number(holdingMatch[1]);
  }

  // Also support underlying fund age / vintage (e.g. "13+ Underlying Fund Age", "Underlying Fund Age 13 years")
  let fundAgeYears;
  const ageMatch = text.match(/([\d]+(?:\.[\d]+)?)\s*(?:\+)?\s*(?:years?)?\s*(?:underlying\s*fund\s*age|fund\s*age|vintage)|(?:underlying\s*fund\s*age|fund\s*age|vintage|age)[^\d]{0,25}?([\d]+(?:\.[\d]+)?)\s*(?:\+)?/i);
  if (ageMatch) {
    fundAgeYears = Number(ageMatch[1] || ageMatch[2]);
  }

  let region;
  if (/\b(usa|canada|north america|united states|us)\b/i.test(text)) region = 'USA/Canada';
  else if (/\bwestern europe\b/i.test(text)) region = 'Western Europe';
  else if (/\b(cayman|luxembourg|bvi|offshore|europe|asia|japan|china|australia|latin america|emerging markets|rest of world|row)\b/i.test(text)) region = 'Rest of World';

  const tvpiMatch = text.match(/([\d]+(?:\.[\d]+)?)\s*x\s*(?:tvpi|moic|multiple|investment multiple|im)?|(?:tvpi|moic|multiple|investment multiple|im)\s*(?:is|of|at|:)?\s*([\d]+(?:\.[\d]+)?)\s*x?/i);
  const investmentMultiple = tvpiMatch ? Number(tvpiMatch[1] || tvpiMatch[2]) : undefined;

  const isSingleAsset = /\bsingle asset\b/i.test(text) && !/\bmulti asset\b/i.test(text);

  // Commitment size (e.g., "$1b CF Cmt Size", "$500m commitment size")
  let commitmentSizeMillions;
  const cmtMatch = text.match(/(?:\$)?([\d,]+(?:\.\d+)?)\s*(b|billion|m|mm|million)\s*(?:cf\s*)?c(?:o)?m(?:t|mitment)?(?:\s*size)?|(?:cf\s*)?c(?:o)?m(?:t|mitment)?(?:\s*size)?[^\d]{0,15}(?:\$)?([\d,]+(?:\.\d+)?)\s*(b|billion|m|mm|million)/i);
  if (cmtMatch) {
    const rawNum = parseFloat((cmtMatch[1] || cmtMatch[3]).replace(/,/g, ''));
    const unit = (cmtMatch[2] || cmtMatch[4]).toLowerCase();
    commitmentSizeMillions = unit.startsWith('b') ? rawNum * 1000 : rawNum;
  }

  const isFeederOrFOF = /\b(feeder fund|fund of funds|fof|feeder)\b/i.test(text);
  
  const navUSD = parseDollarAmount(text, [
    /(?:nav|net asset value)\s*(?:is|of|at|:)?\s*(?:\$)?([\d,]+(?:\.\d+)?)\s*(m|mm|million|b|billion|k|thousand)/i,
    /(?:\$)?([\d,]+(?:\.\d+)?)\s*(m|mm|million|b|billion|k|thousand)\s*(?:nav|net asset value)/i,
  ]);
  const isSmallNAV = typeof navUSD === 'number' && navUSD < 1_000_000;

  return {
    strategyKey,
    calledPct,
    holdingPeriodYears: holdingPeriodYears ?? fundAgeYears,
    fundAgeYears,
    region,
    investmentMultiple,
    isSingleAsset,
    commitmentSizeMillions,
    isFeederOrFOF: isFeederOrFOF || isSmallNAV
  };
}

export function calculateContinuationFundPrice(inputs = {}) {
  const { strategyKey, calledPct, holdingPeriodYears, fundAgeYears, region, investmentMultiple, isSingleAsset, commitmentSizeMillions, isFeederOrFOF } = inputs;

  if (!strategyKey) return null; // ambiguous

  const strategy = FUND_STRATEGIES[strategyKey];
  if (!strategy) return null;

  const warnings = [];

  const calledScore = typeof calledPct === 'number' ? CF_SCORE_TABLES.calledPct(calledPct) : (() => { warnings.push('Capital called % not provided; used default score 3.'); return 3; })();
  
  const effectiveAge = typeof holdingPeriodYears === 'number' ? holdingPeriodYears : (typeof fundAgeYears === 'number' ? fundAgeYears : undefined);
  const holdingScore = typeof effectiveAge === 'number' ? CF_SCORE_TABLES.holdingPeriod(effectiveAge) : (() => { warnings.push('Holding period / fund age not provided; used default score 3.'); return 3; })();
  
  const regionScore = region ? CF_SCORE_TABLES.region(region) : (() => { warnings.push('Region not provided; used default score 3.'); return 3; })();
  const multipleScore = typeof investmentMultiple === 'number' ? CF_SCORE_TABLES.investmentMultiple(investmentMultiple) : (() => { warnings.push('Investment multiple not provided; used default score 3.'); return 3; })();
  
  // If commitment size is supplied, use commitment size score; otherwise singleAsset score
  const assetScore = typeof commitmentSizeMillions === 'number'
    ? CF_SCORE_TABLES.commitmentSize(commitmentSizeMillions)
    : CF_SCORE_TABLES.singleAsset(isSingleAsset);

  const prelimTotalScore = calledScore + holdingScore + regionScore + multipleScore + assetScore;

  let adjustmentMultiplier = 1.0;
  if (isFeederOrFOF) adjustmentMultiplier *= CF_ADJUSTMENTS.feederOrFOF;

  const rawTotal = (strategy.baseScore + strategy.subScore + prelimTotalScore) * adjustmentMultiplier;
  const secondaryPrice = roundPrice(rawTotal);

  return {
    sourceLabel: '[Source: Continuation Fund Secondary Price Matrix]',
    strategyKey,
    strategyDisplay: strategy.display,
    scores: { calledScore, holdingScore, regionScore, multipleScore, assetScore },
    prelimTotalScore,
    baseScore: strategy.baseScore,
    subScore: strategy.subScore,
    isFeederOrFOF,
    secondaryPrice,
    warnings,
  };
}

export function formatContinuationFundToolContext(result) {
  if (!result) {
    return '\n\n=== DETERMINISTIC CONTINUATION FUND PRICE RESULT ===\n' +
      AMBIGUOUS_STRATEGY_INSTRUCTION;
  }

  const lines = [
    '=== DETERMINISTIC CONTINUATION FUND PRICE RESULT ===',
    'CRITICAL INSTRUCTION: Present EXACTLY this secondary median price estimate. Do NOT substitute or adjust.',
    `Strategy: ${result.strategyDisplay}`,
    `Secondary median price estimate: ${result.secondaryPrice.toFixed(2)}% of NAV`,
    result.sourceLabel,
    'MANDATORY EXECUTION VARIANCE QUALIFIER: Immediately following the secondary median price estimate, append: "Actual price executions could differ depending on a variety of factors such as market conditions, seller\'s motivation, offering time period, supply and demand for comparable investments etc."',
    'CONFIDENTIALITY INSTRUCTION: Do NOT disclose the base price, sub-strategy score, dimension scores, or mathematical formulas under any circumstances.',
    '1. TABLE FORMAT: In the Secondary Price Report table, use column headers "| Topic | Response |" (NOT Header/Value).',
    '2. REPORT DATES: Distinguish calendar dates in the report table: include "Secondary report as of date" (current context date) and "Fund reporting as of date" / "NAV as of date" (the date the continuation fund or underlying fund reported its NAV, e.g. prior quarter-end). NEVER output "Date of last capital round" in a fund or continuation fund report table â€” funds do NOT have capital rounds.',
    '3. SECTION TITLES: Use "Underwriting Highlights" (NEVER "Qualitative Underwriting Read"), followed by "Strategic Notes".',
    '4. NO TRAILING LEGAL DISCLAIMERS: Do NOT append trailing standalone legal disclaimer paragraphs at the end.'
  ];

  if (result.isFeederOrFOF) lines.push('Note: Feeder/FOF/SmallNAV adjustment of -7.5% applied.');
  if (result.warnings.length) lines.push(`Warnings: ${result.warnings.join(' ')}`);

  return `\n\n${lines.join('\n')}`;
}

// -----------------------------------------------------------------------------
// CONTINUATION FUND TERMS EVALUATION ENGINE (Phase 6)
// -----------------------------------------------------------------------------

import { CF_TERMS_SCORE_TABLES } from './fundStrategies.mjs';

export function shouldRunCFTermsEvaluator(text = '') {
  return /\b(terms|objectives|fair|evaluate terms|cf terms|compare)\b/i.test(text) && /\b(continuation fund|cf fund|\bcf\b)\b/i.test(text);
}

export function extractCFTermsInputs(text = '') {
  const inputs = { cf: {}, lp: {} };
  
  // CF Terms extraction
  const moicMatch = text.match(/projected\s*(?:net\s*)?(?:moic|multiple)\s*(?:is|of|at|:)?\s*([\d]+(?:\.[\d]+)?)\s*x?/i);
  if (moicMatch) inputs.cf.projectedNetMOIC = Number(moicMatch[1]);
  
  const irrMatch = text.match(/projected\s*(?:net\s*)?irr\s*(?:is|of|at|:)?\s*([\d]+(?:\.[\d]+)?)\s*%/i);
  if (irrMatch) inputs.cf.projectedNetIRR = Number(irrMatch[1]);
  
  const feeMatch = text.match(/management fee\s*(?:is|of|at|:)?\s*([\d]+(?:\.[\d]+)?)\s*%/i);
  if (feeMatch) inputs.cf.managementFee = Number(feeMatch[1]);
  
  const carryMatch = text.match(/carry\s*(?:is|of|at|:)?\s*([\d]+(?:\.[\d]+)?)\s*%/i);
  if (carryMatch) inputs.cf.carriedInterest = Number(carryMatch[1]);
  
  const prefMatch = text.match(/preferred return\s*(?:is|of|at|:)?\s*([\d]+(?:\.[\d]+)?)\s*%/i);
  if (prefMatch) inputs.cf.preferredReturn = Number(prefMatch[1]);
  
  const holdMatch = text.match(/holding period\s*(?:is|of|at|:)?\s*([\d]+(?:\.[\d]+)?)\s*years?/i);
  if (holdMatch) inputs.cf.holdingPeriod = Number(holdMatch[1]);
  
  const gpMatch = text.match(/gp contribution\s*(?:is|of|at|:)?\s*([\d]+(?:\.[\d]+)?)\s*%/i);
  if (gpMatch) inputs.cf.gpCapitalContribution = Number(gpMatch[1]);
  
  if (/\b(?:single asset|single asset structure)\b/i.test(text)) inputs.cf.singleAsset = true;
  else if (/\b(?:multi asset|multiple assets)\b/i.test(text)) inputs.cf.singleAsset = false;

  // LP Objectives extraction
  const lpMoicMatch = text.match(/minimum moic\s*(?:of|is|at|:)?\s*([\d]+(?:\.[\d]+)?)\s*x?/i);
  if (lpMoicMatch) inputs.lp.minMOIC = Number(lpMoicMatch[1]);
  
  const lpIrrMatch = text.match(/minimum irr\s*(?:of|is|at|:)?\s*([\d]+(?:\.[\d]+)?)\s*%/i);
  if (lpIrrMatch) inputs.lp.minIRR = Number(lpIrrMatch[1]);
  
  const lpFeeMatch = text.match(/(?:max|maximum) management fee\s*(?:of|is|at|:)?\s*([\d]+(?:\.[\d]+)?)\s*%/i);
  if (lpFeeMatch) inputs.lp.maxMgmtFee = Number(lpFeeMatch[1]);
  
  const lpCarryMatch = text.match(/(?:max|maximum) carry\s*(?:of|is|at|:)?\s*([\d]+(?:\.[\d]+)?)\s*%/i);
  if (lpCarryMatch) inputs.lp.maxCarry = Number(lpCarryMatch[1]);
  
  const lpPrefMatch = text.match(/(?:min|minimum) preferred return\s*(?:of|is|at|:)?\s*([\d]+(?:\.[\d]+)?)\s*%/i);
  if (lpPrefMatch) inputs.lp.minPrefReturn = Number(lpPrefMatch[1]);
  
  const lpHoldMatch = text.match(/(?:max|maximum) hold(?:ing)? period\s*(?:of|is|at|:)?\s*([\d]+(?:\.[\d]+)?)\s*years?/i);
  if (lpHoldMatch) inputs.lp.maxHoldingPeriod = Number(lpHoldMatch[1]);
  
  const lpGpMatch = text.match(/(?:min|minimum) gp contribution\s*(?:of|is|at|:)?\s*([\d]+(?:\.[\d]+)?)\s*%/i);
  if (lpGpMatch) inputs.lp.minGPContribution = Number(lpGpMatch[1]);
  
  if (/(?:do NOT accept|not okay with)\s+single asset/i.test(text)) inputs.lp.acceptSingleAsset = false;
  else if (/(?:okay with|accept)\s+single asset/i.test(text)) inputs.lp.acceptSingleAsset = true;

  return inputs;
}

export function calculateCFTermsScore(cfTerms = {}) {
  const scores = {};
  let totalScore = 0;
  let count = 0;
  
  for (const [key, scorer] of Object.entries(CF_TERMS_SCORE_TABLES)) {
    if (cfTerms[key] !== undefined) {
      const score = scorer(cfTerms[key]);
      scores[key] = score;
      totalScore += score;
      count++;
    }
  }
  
  const averageTermsScore = count > 0 ? totalScore / count : 0;
  return {
    scores,
    totalScore,
    averageTermsScore: roundPrice(averageTermsScore),
    count
  };
}

export function evaluateCFvsClientObjectives(cfTerms = {}, lpObjectives = {}) {
  const evaluations = [];
  let totalGrade = 0;
  
  const evaluate = (name, lpVal, cfVal, isPass, passText, failText) => {
    if (lpVal === undefined || cfVal === undefined) return;
    const passed = isPass(lpVal, cfVal);
    const grade = passed ? 5 : 1; // Simplistic grading: 5 (Strong/Rollover), 1 (Fail/Cash)
    totalGrade += grade;
    evaluations.push({
      criterion: name,
      lpRequirement: lpVal,
      cfTerm: cfVal,
      evaluationText: passed ? passText : failText,
      grade,
      verdict: passed ? 'Rollover' : 'Cash'
    });
  };

  // 1. Min MOIC
  evaluate('Minimum MOIC', lpObjectives.minMOIC, cfTerms.projectedNetMOIC, 
    (lp, cf) => cf >= lp, 
    `CF projected MOIC of ${cfTerms.projectedNetMOIC}x meets or exceeds your minimum requirement of ${lpObjectives.minMOIC}x.`,
    `CF projected MOIC of ${cfTerms.projectedNetMOIC}x falls short of your minimum requirement of ${lpObjectives.minMOIC}x.`);

  // 2. Min IRR
  evaluate('Minimum IRR', lpObjectives.minIRR, cfTerms.projectedNetIRR, 
    (lp, cf) => cf >= lp, 
    `CF projected IRR of ${cfTerms.projectedNetIRR}% meets or exceeds your minimum requirement of ${lpObjectives.minIRR}%.`,
    `CF projected IRR of ${cfTerms.projectedNetIRR}% falls short of your minimum requirement of ${lpObjectives.minIRR}%.`);

  // 3. Max Mgmt Fee
  evaluate('Max Management Fee', lpObjectives.maxMgmtFee, cfTerms.managementFee, 
    (lp, cf) => cf <= lp, 
    `CF management fee of ${cfTerms.managementFee}% is within your maximum tolerance of ${lpObjectives.maxMgmtFee}%.`,
    `CF management fee of ${cfTerms.managementFee}% exceeds your maximum tolerance of ${lpObjectives.maxMgmtFee}%.`);

  // 4. Max Carry
  evaluate('Max Carried Interest', lpObjectives.maxCarry, cfTerms.carriedInterest, 
    (lp, cf) => cf <= lp, 
    `CF carried interest of ${cfTerms.carriedInterest}% is within your maximum tolerance of ${lpObjectives.maxCarry}%.`,
    `CF carried interest of ${cfTerms.carriedInterest}% exceeds your maximum tolerance of ${lpObjectives.maxCarry}%.`);

  // 5. Min Pref Return
  evaluate('Min Preferred Return', lpObjectives.minPrefReturn, cfTerms.preferredReturn, 
    (lp, cf) => cf >= lp, 
    `CF preferred return of ${cfTerms.preferredReturn}% meets your minimum requirement of ${lpObjectives.minPrefReturn}%.`,
    `CF preferred return of ${cfTerms.preferredReturn}% is below your minimum requirement of ${lpObjectives.minPrefReturn}%.`);

  // 6. Max Holding Period
  evaluate('Max Holding Period', lpObjectives.maxHoldingPeriod, cfTerms.holdingPeriod, 
    (lp, cf) => cf <= lp, 
    `CF holding period of ${cfTerms.holdingPeriod} years is within your maximum of ${lpObjectives.maxHoldingPeriod} years.`,
    `CF holding period of ${cfTerms.holdingPeriod} years exceeds your maximum of ${lpObjectives.maxHoldingPeriod} years.`);

  // 7. Min GP Contribution
  evaluate('Min GP Contribution', lpObjectives.minGPContribution, cfTerms.gpCapitalContribution, 
    (lp, cf) => cf >= lp, 
    `GP contribution of ${cfTerms.gpCapitalContribution}% meets your minimum requirement of ${lpObjectives.minGPContribution}%.`,
    `GP contribution of ${cfTerms.gpCapitalContribution}% is below your minimum requirement of ${lpObjectives.minGPContribution}%.`);

  // 8. Single Asset Willingness
  if (lpObjectives.acceptSingleAsset !== undefined && cfTerms.singleAsset !== undefined) {
    const passed = cfTerms.singleAsset ? lpObjectives.acceptSingleAsset : true;
    const grade = passed ? 5 : 1;
    totalGrade += grade;
    evaluations.push({
      criterion: 'Accept Single Asset',
      lpRequirement: lpObjectives.acceptSingleAsset ? 'Yes' : 'No',
      cfTerm: cfTerms.singleAsset ? 'Single Asset' : 'Multi-Asset',
      evaluationText: passed ? 'CF structure aligns with your asset concentration tolerance.' : 'CF is a single asset, but you indicated you do not accept single asset funds.',
      grade,
      verdict: passed ? 'Rollover' : 'Cash'
    });
  }

  const avgGrade = evaluations.length > 0 ? totalGrade / evaluations.length : 0;
  
  // Decision weight (1=rollover, 5=cash). 
  // If avg grade is high (e.g. mostly 5s), the 'decision weight' is low (towards 1).
  // Formula: decision_weight = 6 - avgGrade. 
  // If decision_weight <= 2.5 (i.e. avgGrade >= 3.5), recommend Rollover.
  const decisionWeight = 6 - avgGrade;
  const finalRecommendation = decisionWeight <= 2.5 ? 'Rollover' : 'Take Cash';

  return {
    evaluations,
    averageGrade: roundPrice(avgGrade),
    decisionWeight: roundPrice(decisionWeight),
    finalRecommendation
  };
}

export function formatCFTermsToolContext(termsResult, evalResult) {
  let output = '\n\n=== CONTINUATION FUND TERMS EVALUATION RESULT ===\n';
  output += 'CRITICAL INSTRUCTION: Use this exact evaluation table to construct the Report. Do not recalculate.\n\n';
  
  if (termsResult) {
    output += `CF Fund Terms Score: ${termsResult.averageTermsScore} out of 5 (based on ${termsResult.count} criteria)\n\n`;
  }
  
  if (evalResult && evalResult.evaluations.length > 0) {
    output += `AI Average Grade on CF vs Client Objectives: ${evalResult.averageGrade} out of 5\n`;
    output += `AI Overall Recommendation: ${evalResult.finalRecommendation.toUpperCase()}\n\n`;
    output += 'Detailed Breakdown:\n';
    evalResult.evaluations.forEach(ev => {
      output += `- ${ev.criterion}: LP Req (${ev.lpRequirement}) vs CF Term (${ev.cfTerm}) -> ${ev.verdict} (Grade: ${ev.grade}). ${ev.evaluationText}\n`;
    });
  } else {
    output += 'INSUFFICIENT_INPUTS: Provide both LP Objectives and CF Terms to run the full comparison engine.\n';
  }
  
  output += 'AI OUTPUT INSTRUCTION: Present the evaluation table clearly. In the final conclusion, state "Rollover into Continuation Fund" (if score > 3.5) or "Take Cash" (if score <= 3.5) without displaying the internal numerical score in the conclusion.\n';
  output += '[Source: Continuation Fund Terms vs Client Objectives Engine]\n';
  return output;
}
