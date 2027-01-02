import { describe, it, expect, afterEach } from 'vitest';
import { extractTargetCash, buildSystemMessage } from '../orchestrator.mjs';
import { sanitizePortfolio, MAX_PORTFOLIO_FUNDS } from '../portfolioValidation.mjs';
import { calculateWarrantPrice } from '../pricingCalculator.mjs';

describe('extractTargetCash', () => {
  it('uses the amount tied to "raise", not the first dollar figure', () => {
    expect(extractTargetCash('My $500M portfolio needs liquidity; raise $50M with at most a 10% discount')).toBe(50_000_000);
  });

  it('handles "generate ~$1.2 billion"', () => {
    expect(extractTargetCash('We want to generate ~$1.2 billion from sales')).toBe(1_200_000_000);
  });

  it('handles "$75 million in cash"', () => {
    expect(extractTargetCash('Portfolio of $900M. We need $75 million in cash.')).toBe(75_000_000);
  });

  it('falls back to the first dollar amount', () => {
    expect(extractTargetCash('Optimize a $150M sale')).toBe(150_000_000);
  });

  it('returns null without an amount', () => {
    expect(extractTargetCash('Optimize my portfolio')).toBeNull();
  });
});

describe('warrant risk-free rate', () => {
  const base = { stockPrice: 10, exercisePrice: 10, yearsToMaturity: 5, volatility: 0.5 };

  it('treats a rate of 1 as 1%, not 100%', () => {
    const result = calculateWarrantPrice({ ...base, riskFreeRate: 1 });
    expect(result.input.normalizedRiskFreeRate).toBeCloseTo(0.01);
  });

  it('keeps decimals and larger percentages working', () => {
    expect(calculateWarrantPrice({ ...base, riskFreeRate: 0.045 }).input.normalizedRiskFreeRate).toBeCloseTo(0.045);
    expect(calculateWarrantPrice({ ...base, riskFreeRate: 4.5 }).input.normalizedRiskFreeRate).toBeCloseTo(0.045);
  });
});

describe('sanitizePortfolio', () => {
  const fund = {
    id: 'Fund 1', name: 'Fund 1', strategy: 'Buyout', vintage: 2020, commitment: 90e6, called: 72e6,
    calledPct: 80, nav: 100e6, unfunded: 18e6, annualDistRate: 9, annualTotalReturn: 12,
  };

  it('re-prices funds on the server, ignoring client-supplied prices', () => {
    const result = sanitizePortfolio([{ ...fund, secondaryPricePercent: 150, estimatedProceeds: 999e6 }]);
    expect(result).not.toBeNull();
    expect(result!.funds[0].secondaryPricePercent).toBeLessThan(110);
    expect(result!.funds[0].estimatedProceeds).toBeLessThan(110e6);
  });

  it('drops rows without a valid positive NAV and reports them', () => {
    const result = sanitizePortfolio([fund, { ...fund, id: 'bad', nav: 'abc' }, { ...fund, id: 'neg', nav: -5 }, null]);
    expect(result!.funds).toHaveLength(1);
    expect(result!.rejectedCount).toBe(3);
  });

  it('rejects out-of-range values instead of passing them through', () => {
    const result = sanitizePortfolio([{ ...fund, calledPct: 400, annualDistRate: Number.NaN }]);
    const f = result!.funds[0];
    expect(f.calledPct).toBeLessThanOrEqual(100);
    expect(Number.isFinite(f.secondaryPricePercent)).toBe(true);
  });

  it('caps the number of funds', () => {
    const many = Array.from({ length: MAX_PORTFOLIO_FUNDS + 5 }, (_, i) => ({ ...fund, id: `F${i}` }));
    const result = sanitizePortfolio(many);
    expect(result!.funds).toHaveLength(MAX_PORTFOLIO_FUNDS);
    expect(result!.rejectedCount).toBe(5);
  });

  it('returns null for non-arrays and empty input', () => {
    expect(sanitizePortfolio('nope')).toBeNull();
    expect(sanitizePortfolio([])).toBeNull();
  });
});

// Sabrina port: the getClientAddress tests stay in FundsXPAI (its HTTP rate limiter is not ported).

describe('optimizer prompt when no basket is feasible', () => {
  it('tells the model plainly and forbids inventing a basket', async () => {
    const portfolio = [
      { id: 'A', name: 'Fund A', strategy: 'Venture', vintage: 2023, commitment: 50e6, called: 10e6, calledPct: 20, nav: 20e6, unfunded: 40e6, annualDistRate: 1, annualTotalReturn: 3 },
      { id: 'B', name: 'Fund B', strategy: 'Venture', vintage: 2024, commitment: 50e6, called: 10e6, calledPct: 20, nav: 15e6, unfunded: 40e6, annualDistRate: 1, annualTotalReturn: 2 },
    ];
    const prompt = await buildSystemMessage(
      'Raise $500M with a minimum price of 95% of NAV',
      {},
      [{ portfolio }],
      []
    );
    expect(prompt).toContain('NO FEASIBLE SALE BASKET');
    expect(prompt).toContain('DO NOT invent');
    expect(prompt).not.toContain('OPTIMIZED MULTI-FUND SALE BASKET');
    expect(prompt).not.toContain('75.43');
  });
});
