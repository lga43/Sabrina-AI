import { describe, it, expect } from 'vitest';
import { parsePortfolioDocx } from '../portfolioParser.mjs';
import { estimatePortfolioPricing, calculatePortfolioSummary } from '../pricingCalculator.mjs';
import { optimizeSecondarySale } from '../portfolioOptimizer.mjs';

describe('Portfolio Docx Parsing and Optimization', () => {
  const sampleDocxHtml = `
  <table>
    <tr>
      <td><p><strong>Fund</strong></p></td>
      <td><p><strong>Cmt Amt (millions)</strong></p></td>
      <td><p><strong>NAV (millions)</strong></p></td>
      <td><p><strong>Fund</strong></p></td>
      <td><p><strong>Sponsor</strong></p></td>
      <td><p><strong>Strategy</strong></p></td>
      <td><p><strong>Vintage</strong></p></td>
      <td><p><strong>Called (% of Cmt)</strong></p></td>
      <td><p><strong>Annual Distribution Rate %</strong></p></td>
      <td><p><strong>Annual Total Return</strong></p></td>
    </tr>
    <tr>
      <td><p>Fund A</p></td>
      <td><p>$90</p></td>
      <td><p>$100</p></td>
      <td><p>Blackstone X</p></td>
      <td><p>Blackstone</p></td>
      <td><p>Buyout</p></td>
      <td><p>2020</p></td>
      <td><p>80%</p></td>
      <td><p>9%</p></td>
      <td><p>12%</p></td>
    </tr>
    <tr>
      <td><p>Fund B</p></td>
      <td><p>$150</p></td>
      <td><p>$200</p></td>
      <td><p>Capstone II</p></td>
      <td><p>Capstone</p></td>
      <td><p>Growth</p></td>
      <td><p>2010</p></td>
      <td><p>75%</p></td>
      <td><p>3%</p></td>
      <td><p>2%</p></td>
    </tr>
    <tr>
      <td><p>Fund C</p></td>
      <td><p>$175</p></td>
      <td><p>$300</p></td>
      <td><p>KKR V</p></td>
      <td><p>KKR</p></td>
      <td><p>Venture</p></td>
      <td><p>2018</p></td>
      <td><p>60%</p></td>
      <td><p>6%</p></td>
      <td><p>8%</p></td>
    </tr>
  </table>
  `;

  it('correctly extracts structured funds from Docx HTML table', () => {
    const funds = parsePortfolioDocx(sampleDocxHtml);
    expect(funds.length).toBe(3);

    // Fund A
    expect(funds[0].id).toBe('Fund A');
    expect(funds[0].name).toContain('Blackstone X');
    expect(funds[0].strategy).toBe('Buyout');
    expect(funds[0].vintage).toBe(2020);
    expect(funds[0].commitment).toBe(90_000_000);
    expect(funds[0].nav).toBe(100_000_000);
    expect(funds[0].calledPct).toBe(80);
    expect(funds[0].called).toBe(72_000_000);
    expect(funds[0].unfunded).toBe(18_000_000);
    expect(funds[0].annualDistRate).toBe(9);
    expect(funds[0].estimatedQuarterlyDistributions).toBe(2_250_000);
    expect(funds[0].annualTotalReturn).toBe(12);

    // Fund B
    expect(funds[1].id).toBe('Fund B');
    expect(funds[1].name).toContain('Capstone II');
    expect(funds[1].strategy).toBe('Growth');
    expect(funds[1].vintage).toBe(2010);
    expect(funds[1].commitment).toBe(150_000_000);
    expect(funds[1].nav).toBe(200_000_000);
    expect(funds[1].calledPct).toBe(75);
    expect(funds[1].called).toBe(112_500_000);
    expect(funds[1].annualTotalReturn).toBe(2);

    // Fund C
    expect(funds[2].id).toBe('Fund C');
    expect(funds[2].name).toContain('KKR V');
    expect(funds[2].strategy).toBe('Venture');
    expect(funds[2].vintage).toBe(2018);
    expect(funds[2].commitment).toBe(175_000_000);
    expect(funds[2].nav).toBe(300_000_000);
    expect(funds[2].calledPct).toBe(60);
    expect(funds[2].called).toBe(105_000_000);
    expect(funds[2].annualTotalReturn).toBe(8);
  });

  it('estimates secondary pricing and calculates mathematically validated weighted averages', () => {
    const funds = parsePortfolioDocx(sampleDocxHtml);
    const priced = estimatePortfolioPricing(funds);
    const summary = calculatePortfolioSummary(priced);

    expect(summary.totalNav).toBe(600_000_000);
    expect(summary.totalCommitment).toBe(415_000_000);
    expect(summary.totalCalled).toBe(289_500_000);

    // Verify mathematical identity: totalProceeds = sum(nav * pricePercent / 100)
    let calculatedProceeds = 0;
    priced.forEach(f => {
      calculatedProceeds += (f.nav * (f.secondaryPricePercent / 100));
    });
    expect(summary.totalProceeds).toBeCloseTo(calculatedProceeds, 1);

    // Weighted average blended price MUST equal (totalProceeds / totalNav) * 100
    const expectedBlended = (calculatedProceeds / 600_000_000) * 100;
    expect(summary.blendedSecondaryPricePercent).toBeCloseTo(expectedBlended, 2);

    // Weighted average MUST lie between minimum and maximum component price
    const minPrice = Math.min(...priced.map(f => f.secondaryPricePercent));
    const maxPrice = Math.max(...priced.map(f => f.secondaryPricePercent));
    expect(summary.blendedSecondaryPricePercent).toBeGreaterThanOrEqual(minPrice);
    expect(summary.blendedSecondaryPricePercent).toBeLessThanOrEqual(maxPrice);
  });

  it('optimizes secondary sale for $30M cash target with 85% price floor and qualitative preferences', () => {
    const funds = parsePortfolioDocx(sampleDocxHtml);
    const priced = estimatePortfolioPricing(funds);

    const optResult = optimizeSecondarySale(priced, 30_000_000, 15, 0, {
      retainHighestReturn: true,
      sellLowestCalled: true,
      minPriceFloorPct: 85
    });

    expect(optResult.totalPortfolioNav).toBe(600_000_000);
    expect(optResult.minPriceFloorPercent).toBe(85);

    // Verify partial trim solutions
    expect(optResult.validPartialTrims.length).toBeGreaterThan(0);
    const fundATrim = optResult.partialTrims.find(t => t.fundName.includes('Blackstone'));
    expect(fundATrim).toBeDefined();
    expect(fundATrim!.meetsPriceFloor).toBe(true);
    expect(fundATrim!.proceeds).toBe(30_000_000);
    expect(fundATrim!.navToSell).toBeGreaterThan(30_000_000);
    expect(fundATrim!.navToSell).toBeLessThan(35_000_000);
    expect(fundATrim!.remainingFundNav).toBe(fundATrim!.navToSell ? Math.round((100_000_000 - fundATrim!.navToSell) * 100) / 100 : 0);

    // Verify preference rankings
    expect(optResult.rankedByReturn[0].annualTotalReturn).toBe(12); // Fund A is highest return
    expect(optResult.rankedByCalled[0].calledPct).toBe(60); // Fund C is lowest called %
  });

  it('optimizes Larry 10-Fund Portfolio: $150M cash, 80% blended price floor, multi-objective constraints', () => {
    const sample10DocxHtml = `
    <table>
      <tr>
        <td><p><strong>Fund</strong></p></td>
        <td><p><strong>Cmt Amt (millions)</strong></p></td>
        <td><p><strong>NAV (millions)</strong></p></td>
        <td><p><strong>Strategy</strong></p></td>
        <td><p><strong>Vintage</strong></p></td>
        <td><p><strong>Called (% of Cmt)</strong></p></td>
        <td><p><strong>Annual Distribution Rate %</strong></p></td>
        <td><p><strong>Annual Total Return</strong></p></td>
      </tr>
      <tr><td><p>Fund 1</p></td><td><p>$90</p></td><td><p>$100</p></td><td><p>Buyout Mega</p></td><td><p>2020</p></td><td><p>80%</p></td><td><p>9%</p></td><td><p>12%</p></td></tr>
      <tr><td><p>Fund 2</p></td><td><p>$150</p></td><td><p>$200</p></td><td><p>Growth</p></td><td><p>2010</p></td><td><p>75%</p></td><td><p>3%</p></td><td><p>2%</p></td></tr>
      <tr><td><p>Fund 3</p></td><td><p>$175</p></td><td><p>$300</p></td><td><p>Venture</p></td><td><p>2018</p></td><td><p>60%</p></td><td><p>6%</p></td><td><p>8%</p></td></tr>
      <tr><td><p>Fund 4</p></td><td><p>$200</p></td><td><p>$225</p></td><td><p>Infrastructure</p></td><td><p>2020</p></td><td><p>50%</p></td><td><p>5%</p></td><td><p>6%</p></td></tr>
      <tr><td><p>Fund 5</p></td><td><p>$250</p></td><td><p>$275</p></td><td><p>Distressed Debt</p></td><td><p>2018</p></td><td><p>90%</p></td><td><p>6%</p></td><td><p>9%</p></td></tr>
      <tr><td><p>Fund 6</p></td><td><p>$350</p></td><td><p>$400</p></td><td><p>Loans</p></td><td><p>2024</p></td><td><p>30%</p></td><td><p>9%</p></td><td><p>11%</p></td></tr>
      <tr><td><p>Fund 7</p></td><td><p>$100</p></td><td><p>$175</p></td><td><p>Natural Resources</p></td><td><p>2022</p></td><td><p>50%</p></td><td><p>8%</p></td><td><p>12%</p></td></tr>
      <tr><td><p>Fund 8</p></td><td><p>$150</p></td><td><p>$200</p></td><td><p>Real Estate</p></td><td><p>2021</p></td><td><p>60%</p></td><td><p>4%</p></td><td><p>6%</p></td></tr>
      <tr><td><p>Fund 9</p></td><td><p>$175</p></td><td><p>$185</p></td><td><p>Global Macro</p></td><td><p>2025</p></td><td><p>100%</p></td><td><p>12%</p></td><td><p>13%</p></td></tr>
      <tr><td><p>Fund 10</p></td><td><p>$265</p></td><td><p>$300</p></td><td><p>Buyout Middle-Mkt</p></td><td><p>2020</p></td><td><p>70%</p></td><td><p>6%</p></td><td><p>9%</p></td></tr>
    </table>
    `;

    const funds = parsePortfolioDocx(sample10DocxHtml);
    expect(funds.length).toBe(10);

    const priced = estimatePortfolioPricing(funds);
    const summary = calculatePortfolioSummary(priced);
    expect(summary.totalNav).toBe(2_360_000_000);
    expect(summary.blendedSecondaryPricePercent).toBe(89.51);

    // Run optimization: $150M cash, 80% blended average price floor
    const optResult = optimizeSecondarySale(priced, 150_000_000, 20, 0, {
      holdHighestDistRate: true,
      sellLowestReturn: true,
      sellHighestUncalled: true,
      minPriceFloorPct: 80
    });

    // The optimizer must find a feasible solution
    expect(optResult.feasible).toBe(true);

    // The price floor is treated as a blended average (not a per-fund exclusion)
    expect(optResult.priceFloorIsBlendedAverage).toBe(true);
    expect(optResult.minPriceFloorPercent).toBe(80);

    // Blended price of the optimal basket must meet or exceed the 80% floor
    expect(optResult.blendedPricePercent).toBeGreaterThanOrEqual(80);

    // Cash raised must meet or exceed the $150M target
    expect(optResult.cashRaised).toBeGreaterThanOrEqual(150_000_000);

    // Optimal multi-fund basket verification
    expect(optResult.soldFunds.length).toBe(2);
    expect(optResult.soldFunds[0].name).toContain('Fund 2');
    expect(optResult.soldFunds[1].name).toContain('Fund 4');
    expect(optResult.blendedPricePercent).toBe(91.42);
    expect(optResult.cashRaised).toBe(150_000_000);
    expect(optResult.totalNavSold).toBe(164_078_787.25);
    expect(optResult.uncalledEliminated).toBe(51_618_395.95);
    expect(optResult.remainingDistributions).toBe(38_101_108.86);

    // Post-sale remaining portfolio summary must cover all 10 funds
    expect(optResult.postSaleFunds).toBeDefined();
    expect(optResult.postSaleFunds.length).toBe(10);

    // Every post-sale fund must have new portfolio weight fields
    optResult.postSaleFunds.forEach((f: any) => {
      expect(f.newPortfolioWeight).toBeDefined();
      expect(f.calledAmt).toBeDefined();
      expect(f.uncalledAmt).toBeDefined();
    });

    // Fund 2 single-fund trim must still be in validPartialTrims (single-fund blended = own price ≥ 80%)
    const fund2Trim = optResult.validPartialTrims.find((t: any) => t.fundName.includes('Fund 2'));
    expect(fund2Trim).toBeDefined();
    expect(fund2Trim!.pricePercent).toBe(90.45);
    expect(fund2Trim!.navToSell).toBeCloseTo(165_837_479.27, 0);
    expect(fund2Trim!.proceeds).toBe(150_000_000);
    expect(fund2Trim!.annualDistRate).toBe(3);
    expect(fund2Trim!.annualTotalReturn).toBe(2);

    // Fund 4 single-fund trim must still be in validPartialTrims
    const fund4Trim = optResult.validPartialTrims.find((t: any) => t.fundName.includes('Fund 4'));
    expect(fund4Trim).toBeDefined();
    expect(fund4Trim!.pricePercent).toBe(92.41);
    expect(fund4Trim!.uncalledEliminated).toBeCloseTo(72_142_264.55, 0);

    // Fund 3 (78.63%) single-fund trim must NOT be feasible on its own (below 80% floor individually)
    const fund3Trim = optResult.validPartialTrims.find((t: any) => t.fundName.includes('Fund 3'));
    expect(fund3Trim).toBeUndefined();

    // Rankings verification
    expect(optResult.rankedByLowestReturn![0].id).toBe('Fund 2'); // Lowest return = 2%
    expect(optResult.rankedByDistRate![0].id).toBe('Fund 9');     // Highest Annual Distribution Rate = 12%
    expect(optResult.rankedByUncalled![0].id).toBe('Fund 6');     // Highest uncalled = $245M

    // Portfolio-level totals must be attached
    expect(optResult.totalPortfolioNav).toBe(2_360_000_000);
    expect(optResult.totalPortfolioCommitment).toBeGreaterThan(0);
    expect(optResult.totalUncalled).toBeGreaterThan(0);
  });
});

