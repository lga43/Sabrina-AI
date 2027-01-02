import { describe, it, expect } from 'vitest';
import { optimizeSecondarySale } from '../portfolioOptimizer.mjs';
import { describeFundRankings } from '../rankingFacts.mjs';

const fund = (id: string, overrides: Record<string, unknown> = {}) => ({
  id,
  name: id,
  strategy: 'Buyout',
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

describe('Lagrange optimizer', () => {
  it('meets the minimum average price exactly, keeping the preferred fund in the mix', () => {
    // No 50/50 split of A (95.01%) and B (94.41%) reaches 95%, so the cap is lifted. The optimum
    // keeps as much of the preferred fund B (lowest return) as the 95% minimum allows.
    const funds = [
      fund('A', { secondaryPricePercent: 95.01, annualTotalReturn: 12 }),
      fund('B', { secondaryPricePercent: 94.41, annualTotalReturn: 2 }),
    ];
    const result = optimizeSecondarySale(funds, 50_000_000, 5, 0, { minPriceFloorPct: 95 });
    expect(result.feasible).toBe(true);
    expect(result.allocationMethod).toBe('lagrange');
    expect(result.soldFunds.map((f: { id: string }) => f.id).sort()).toEqual(['A', 'B']);
    expect(result.blendedPricePercent).toBeCloseTo(95, 1);
    expect(result.shadowPrice).toBeGreaterThan(0);
    expect(result.cashRaised).toBeCloseTo(50_000_000, -2);
  });

  it('caps any one fund at half the cash when the minimum allows it', () => {
    const funds = [
      fund('A', { annualTotalReturn: 2, annualDistRate: 2, unfunded: 90_000_000 }),
      fund('B', { annualTotalReturn: 6 }),
      fund('C', { annualTotalReturn: 12, annualDistRate: 9 }),
    ];
    const result = optimizeSecondarySale(funds, 40_000_000, 20, 0, { minPriceFloorPct: 80 });
    expect(result.maxSharePerFund).toBe(0.5);
    for (const f of result.soldFunds) expect(f.cashRaised).toBeLessThanOrEqual(20_000_000 + 1);
    expect(result.soldFunds[0].id).toBe('A');
  });

  it('uses a single fund only when no mix can meet the minimum', () => {
    // With a 99.5% minimum and A priced exactly at 99.5%, any amount of B (90%) pulls the
    // average below the minimum, so only A can be sold.
    const funds = [
      fund('A', { secondaryPricePercent: 99.5, annualTotalReturn: 12 }),
      fund('B', { secondaryPricePercent: 90, annualTotalReturn: 2 }),
    ];
    const result = optimizeSecondarySale(funds, 50_000_000, 1, 0, { minPriceFloorPct: 99.5 });
    expect(result.feasible).toBe(true);
    expect(result.soldFunds.map((f: { id: string }) => f.id)).toEqual(['A']);
  });

  it('returns a compromise when the minimum price cannot be reached', () => {
    const funds = [fund('A', { secondaryPricePercent: 90 }), fund('B', { secondaryPricePercent: 91 })];
    const result = optimizeSecondarySale(funds, 50_000_000, 0, 0, { minPriceFloorPct: 100 });
    expect(result.allocationMethod).toBe('lagrange-compromise');
    expect(result.constraintsMet.blendedPrice).toBe(false);
    expect(result.compromise.requestedPricePercent).toBe(100);
    expect(result.compromise.maxAchievablePricePercent).toBeCloseTo(90.5, 1);
    expect(result.cashRaised).toBeCloseTo(50_000_000, -2);
  });

  it('meets a minimum-distribution floor exactly instead of rejecting the sale', () => {
    // The preferred basket (A + B) gives up too much distribution; the solver shifts cash into
    // the low-distribution fund C just enough to keep the floor.
    const funds = [
      fund('A', { annualTotalReturn: 2, annualDistRate: 3, estimatedQuarterlyDistributions: 1_500_000 }),
      fund('B', { annualTotalReturn: 4, annualDistRate: 8, unfunded: 60_000_000, estimatedQuarterlyDistributions: 4_000_000 }),
      fund('C', { annualTotalReturn: 9, annualDistRate: 1, estimatedQuarterlyDistributions: 250_000 }),
    ];
    const total = 1_500_000 + 4_000_000 + 250_000;
    const preferred = optimizeSecondarySale(funds, 60_000_000, 20, 0, { minPriceFloorPct: 80 });
    const floor = preferred.remainingDistributions + 500_000;
    expect(floor).toBeLessThan(total);
    const result = optimizeSecondarySale(funds, 60_000_000, 20, floor, { minPriceFloorPct: 80 });
    expect(result.feasible).toBe(true);
    expect(result.remainingDistributions).toBeCloseTo(floor, -3);
    expect(result.cashRaised).toBeCloseTo(60_000_000, -2);
  });

  it('reports the distribution multiplier when the floor binds', () => {
    const funds = [
      fund('A', { annualTotalReturn: 2, annualDistRate: 3, estimatedQuarterlyDistributions: 1_500_000 }),
      fund('B', { annualTotalReturn: 4, annualDistRate: 8, unfunded: 60_000_000, estimatedQuarterlyDistributions: 4_000_000 }),
      fund('C', { annualTotalReturn: 9, annualDistRate: 1, estimatedQuarterlyDistributions: 250_000 }),
    ];
    const preferred = optimizeSecondarySale(funds, 60_000_000, 20, 0, { minPriceFloorPct: 80 });
    expect(preferred.distributionMultiplier).toBe(0);
    const bound = optimizeSecondarySale(funds, 60_000_000, 20, preferred.remainingDistributions + 500_000, { minPriceFloorPct: 80 });
    expect(bound.distributionMultiplier).toBeGreaterThan(0);
  });

  it('relaxes an impossible distribution floor to the most that can be kept (best compromise)', () => {
    const funds = [
      fund('A', { estimatedQuarterlyDistributions: 1_500_000 }),
      fund('B', { estimatedQuarterlyDistributions: 4_000_000 }),
    ];
    const r = optimizeSecondarySale(funds, 60_000_000, 20, 5_400_000, { minPriceFloorPct: 80 });
    expect(r.feasible).toBe(true);
    // The half-the-cash cap holds: 30M from each of A and B (90M capacity each) gives up
    // 1/3 of A's 1.5M and 1/3 of B's 4M, keeping 5.5M − 0.5M − 1.333M.
    const relaxed = r.relaxedConstraints.find((c: { constraint: string }) => c.constraint === 'minDistributions');
    expect(relaxed.requested).toBe(5_400_000);
    expect(relaxed.applied).toBeCloseTo(5_500_000 - 500_000 - 4_000_000 / 3, -3);
    expect(r.maxSharePerFund).toBe(0.5);
    expect(r.soldFunds.map((f: { id: string }) => f.id).sort()).toEqual(['A', 'B']);
  });

  it('relaxes an allocation limit that the cash target cannot reach to the tightest that works', () => {
    // A is 400 of 700 NAV. A 40% limit needs ~160M NAV of A sold, more than the 90M raised.
    const funds = [fund('A', { nav: 400_000_000 }), fund('B'), fund('C'), fund('D')];
    const r = optimizeSecondarySale(funds, 90_000_000, 20, 0, { minPriceFloorPct: 80, maxAllocationPct: 40 });
    expect(r.feasible).toBe(true);
    const relaxed = r.relaxedConstraints.find((c: { constraint: string }) => c.constraint === 'maxAllocation');
    expect(relaxed.requested).toBe(40);
    expect(relaxed.applied).toBeGreaterThan(40);
    const maxWeight = Math.max(...r.postSaleFunds.map((f: { newPortfolioWeight: number }) => f.newPortfolioWeight));
    expect(maxWeight).toBeLessThanOrEqual(relaxed.applied + 0.05);
  });

  it('still reports no basket when the portfolio cannot raise the cash at all', () => {
    const funds = [fund('A', { nav: 10_000_000 }), fund('B', { nav: 10_000_000 })];
    const result = optimizeSecondarySale(funds, 50_000_000, 20, 0, { minPriceFloorPct: 80 });
    expect(result.feasible).toBe(false);
  });
});

describe('Lagrange compromise on the trade-off frontier', () => {
  // The 10-fund test file's shape: Fund 2/4 preferred (low return/distribution, high uncalled),
  // Fund 10/1 priced highest. A 100% minimum is out of reach (max ~94.7% with the 50% cap).
  const funds = [
    fund('Fund 1', { nav: 100e6, annualTotalReturn: 12, annualDistRate: 9, unfunded: 18e6, secondaryPricePercent: 94.01 }),
    fund('Fund 2', { nav: 200e6, annualTotalReturn: 2, annualDistRate: 3, unfunded: 37.5e6, secondaryPricePercent: 90.45 }),
    fund('Fund 4', { nav: 225e6, annualTotalReturn: 6, annualDistRate: 5, unfunded: 100e6, secondaryPricePercent: 92.41 }),
    fund('Fund 5', { nav: 275e6, annualTotalReturn: 9, annualDistRate: 6, unfunded: 25e6, secondaryPricePercent: 93.25 }),
    fund('Fund 10', { nav: 300e6, annualTotalReturn: 9, annualDistRate: 6, unfunded: 79.5e6, secondaryPricePercent: 95.41 }),
  ];
  const result = optimizeSecondarySale(funds, 150e6, 0, 0, { minPriceFloorPct: 100 });

  it('sells a group of funds at a price between the preference optimum and the maximum', () => {
    const c = result.compromise;
    expect(result.allocationMethod).toBe('lagrange-compromise');
    expect(result.soldFunds.length).toBeGreaterThanOrEqual(2);
    expect(c.knee.pricePercent).toBeGreaterThan(c.frontier[0].pricePercent);
    expect(c.knee.pricePercent).toBeLessThanOrEqual(c.maxAchievablePricePercent);
    expect(result.blendedPricePercent).toBeCloseTo(c.knee.pricePercent, 1);
  });

  it('includes the maximum-price basket with its real objective score', () => {
    const c = result.compromise;
    const last = c.frontier[c.frontier.length - 1];
    expect(last.pricePercent).toBeCloseTo(c.maxAchievablePricePercent, 2);
    expect(last.shadowPrice).toBeNull();
    expect(c.maxAchievablePreferenceRetainedPercent).toBe(last.preferenceRetainedPercent);
    expect(c.maxAchievablePreferenceRetainedPercent).toBeLessThan(c.knee.preferenceRetainedPercent);
  });

  it('reports a frontier whose price rises as preference score falls', () => {
    const f = result.compromise.frontier;
    for (let i = 1; i < f.length; i++) {
      expect(f[i].pricePercent).toBeGreaterThanOrEqual(f[i - 1].pricePercent - 0.01);
      expect(f[i].preferenceRetainedPercent).toBeLessThanOrEqual(f[i - 1].preferenceRetainedPercent + 0.01);
    }
  });
});

describe('ranking facts', () => {
  const funds = [
    fund('Fund 2', { annualTotalReturn: 2, annualDistRate: 3, secondaryPricePercent: 90.45 }),
    fund('Fund 4', { annualTotalReturn: 6, annualDistRate: 5, unfunded: 100_000_000, secondaryPricePercent: 92.41 }),
    fund('Fund 8', { annualTotalReturn: 6, annualDistRate: 4, unfunded: 60_000_000, secondaryPricePercent: 84.75 }),
    fund('Fund 10', { annualTotalReturn: 9, annualDistRate: 6, secondaryPricePercent: 95.41 }),
  ];
  const text = describeFundRankings(funds, new Set(['Fund 2', 'Fund 4']));

  it('names the true two lowest distribution rates', () => {
    expect(text).toContain('The 2 lowest Annual Distribution Rates: Fund 2 (3%), Fund 8 (4%).');
  });

  it('never hides a tie at the cut-off', () => {
    expect(text).toContain('The 2 lowest Annual Total Returns: Fund 2 (2%), Fund 4 (6%), Fund 8 (6%) (tie at 6%, so 3 funds qualify).');
    expect(text).toMatch(/Fund 4 \[SOLD in basket\]: Annual Total Return 6% — tied 2nd lowest of 4 \(with Fund 8\)/);
  });

  it('ranks the highest price correctly', () => {
    expect(text).toContain('The highest Secondary Median Price Estimate: Fund 10 (95.41% of NAV).');
  });

  it('states fund ages and price thresholds', () => {
    const aged = describeFundRankings(
      [fund('Old', { vintage: 2010, secondaryPricePercent: 78.63 }), fund('New', { vintage: 2021, secondaryPricePercent: 84.75 })],
      new Set(),
      2026,
    );
    expect(aged).toContain('Funds 10 or more years past vintage (as of 2026): Old (16 years).');
    expect(aged).toContain('Priced below 80% of NAV on its own: Old (78.63%).');
    expect(aged).toContain('Priced below 85% of NAV on its own: Old (78.63%), New (84.75%).');
  });
});
