import { describe, it, expect } from 'vitest';
import { parseSaleInstructions, parseCustomWeights, parseMaxAllocation, parseHolds } from '../saleInstructions.mjs';
import { optimizeSecondarySale } from '../portfolioOptimizer.mjs';

const fund = (id: string, overrides: Record<string, unknown> = {}) => ({
  id,
  name: id,
  strategy: 'Growth Equity',
  vintage: 2020,
  commitment: 100_000_000,
  nav: 100_000_000,
  calledPct: 80,
  unfunded: 20_000_000,
  annualDistRate: 5,
  annualTotalReturn: 8,
  secondaryPricePercent: 90,
  estimatedQuarterlyDistributions: 1_250_000,
  ...overrides,
});

const portfolio = [
  fund('Fund 1', { strategy: 'Buyout' }),
  fund('Fund 2', { strategy: 'Venture Capital' }),
  fund('Fund 9', { strategy: 'Real Estate' }),
  fund('Fund 10', { strategy: 'Buyout - Large Cap' }),
];

describe('sale instruction parsing', () => {
  it("reads Larry's three test prompts", () => {
    const i = parseSaleInstructions('Raise $150 million, with constraint of minimum average price of 100% of NAV. No other constraints.', portfolio);
    expect(i.priceOnly).toBe(true);
    expect(i.holdIds).toEqual([]);
    expect(i.maxAllocationPct).toBeNull();

    const ii = parseSaleInstructions('Raise $150 million, with constraints 1) hold the buyout funds and 2) minimum average price of 100% of NAV on sale', portfolio);
    expect(ii.holdIds.sort()).toEqual(['Fund 1', 'Fund 10']);
    expect(ii.priceOnly).toBe(false);

    const iii = parseSaleInstructions('Raise $150 million, with constraints 1) my maximum remaining percentage allocation per fund is 20% of the total portfolio and 2) minimum average price of 100% of NAV on sale.', portfolio);
    expect(iii.maxAllocationPct).toBe(20);
    expect(iii.holdIds).toEqual([]);
  });

  it('separates hard holds, soft holds and preference phrases', () => {
    expect(parseHolds('prefer to keep venture and do not sell Fund 9', portfolio)).toEqual({ holdIds: ['Fund 9'], softHoldIds: ['Fund 2'] });
    expect(parseHolds('hold funds with the highest Annual Distribution Rate', portfolio)).toEqual({ holdIds: [], softHoldIds: [] });
  });

  it('reads custom and ranked weights', () => {
    expect(parseCustomWeights('weights: distributions 50%, returns 30%, uncalled 20%')).toEqual({ distributions: 50, returns: 30, uncalled: 20 });
    expect(parseCustomWeights('rank: 1) distributions 2) returns 3) uncalled')).toEqual({ distributions: 3, returns: 2, uncalled: 1 });
    expect(parseCustomWeights('distributions are twice as important as returns')).toEqual({ distributions: 2, returns: 1, uncalled: 0 });
    expect(parseCustomWeights('sell the lowest return funds')).toBeNull();
  });

  it('reads the allocation limit in several phrasings', () => {
    expect(parseMaxAllocation('no fund should be more than 15% of the portfolio')).toBe(15);
    expect(parseMaxAllocation('cap the allocation per fund at 25%')).toBe(25);
    expect(parseMaxAllocation('raise $50M at a minimum price of 90%')).toBeNull();
  });
});

describe('optimizer with sale instructions', () => {
  const ids = (r: { soldFunds: { id: string }[] }) => r.soldFunds.map((f) => f.id).sort();

  it('never sells a held fund', () => {
    const funds = [
      fund('A', { strategy: 'Buyout', annualTotalReturn: 2, secondaryPricePercent: 95 }),
      fund('B', { annualTotalReturn: 6 }),
      fund('C', { annualTotalReturn: 9 }),
    ];
    const free = optimizeSecondarySale(funds, 40_000_000, 20, 0, { minPriceFloorPct: 80 });
    expect(ids(free)).toContain('A');
    const held = optimizeSecondarySale(funds, 40_000_000, 20, 0, { minPriceFloorPct: 80, holdIds: ['A'] });
    expect(held.feasible).toBe(true);
    expect(ids(held)).not.toContain('A');
    expect(held.heldFunds.map((f: { name: string }) => f.name)).toEqual(['A']);
  });

  it('with no other preferences, maximises price alone', () => {
    const funds = [
      fund('A', { secondaryPricePercent: 96, annualTotalReturn: 14 }),
      fund('B', { secondaryPricePercent: 95, annualTotalReturn: 13 }),
      fund('C', { secondaryPricePercent: 85, annualTotalReturn: 2 }),
    ];
    const r = optimizeSecondarySale(funds, 40_000_000, 20, 0, { minPriceFloorPct: 80, priceOnly: true });
    expect(r.objective).toBe('price');
    expect(ids(r)).toEqual(['A', 'B']);
  });

  it('applies custom weights', () => {
    const funds = [
      fund('LowDist', { annualDistRate: 1, annualTotalReturn: 14 }),
      fund('LowRet', { annualDistRate: 9, annualTotalReturn: 1 }),
      fund('Mid', { annualDistRate: 5, annualTotalReturn: 8 }),
    ];
    const r = optimizeSecondarySale(funds, 40_000_000, 20, 0, { minPriceFloorPct: 80, customWeights: { distributions: 1 } });
    expect(r.appliedWeights.distributions).toBe(1);
    expect(r.soldFunds[0].id).toBe('LowDist');
  });

  it('sells an over-weight fund down to the allocation limit', () => {
    // A is 400 of 700 NAV and the preferred keep (highest return); a 60% limit forces some of it out.
    const funds = [
      fund('A', { nav: 400_000_000, annualTotalReturn: 15, annualDistRate: 9 }),
      fund('B', { annualTotalReturn: 2 }),
      fund('C', { annualTotalReturn: 3 }),
      fund('D', { annualTotalReturn: 4 }),
    ];
    const free = optimizeSecondarySale(funds, 100_000_000, 20, 0, { minPriceFloorPct: 80 });
    expect(ids(free)).not.toContain('A');
    const r = optimizeSecondarySale(funds, 100_000_000, 20, 0, { minPriceFloorPct: 80, maxAllocationPct: 60 });
    expect(r.feasible).toBe(true);
    const navSold = new Map(r.soldFunds.map((f: { id: string; cashRaised: number }) => [f.id, f.cashRaised / 0.9]));
    const totalSold = [...navSold.values()].reduce((s, v) => s + v, 0);
    const aWeight = (400_000_000 - (navSold.get('A') || 0)) / (700_000_000 - totalSold);
    expect(aWeight).toBeLessThanOrEqual(0.6 + 1e-6);
    expect(r.requiredAllocationSales.map((f: { name: string }) => f.name)).toEqual(['A']);
  });

  it('flags a held fund that stays above the allocation limit', () => {
    const funds = [
      fund('A', { nav: 400_000_000 }),
      fund('B'),
      fund('C'),
      fund('D'),
    ];
    const r = optimizeSecondarySale(funds, 100_000_000, 20, 0, { minPriceFloorPct: 80, maxAllocationPct: 60, holdIds: ['A'] });
    expect(r.allocationConflicts.map((f: { name: string }) => f.name)).toEqual(['A']);
  });
});
