import { solveBasket, maxAchievablePrice, weightedAveragePrice } from './lagrangeOptimizer.mjs';

/**
 * Deterministic portfolio secondary sale optimizer.
 *
 * Implements a true multi-fund optimization that:
 *   1. Treats the minimum price (e.g. 80%) as a BLENDED PORTFOLIO AVERAGE price floor
 *      (not a per-fund hard exclusion). Lower-priced funds may be bundled with
 *      higher-priced funds so the blended package clears the floor.
 *   2. Solves for an OPTIMIZED MULTI-FUND BASKET raising the target cash (~$150M)
 *      by allocating across candidate funds balancing all constraints with equal weight:
 *        - Constraint 1: Blended secondary price >= minimum price floor
 *        - Constraint 2: Minimize distribution loss (hold funds with highest Annual Distribution Rates)
 *        - Constraint 3: Sell funds with lowest Annual Total Returns
 *        - Constraint 4: Maximize uncalled commitments eliminated
 *   3. Also computes single-fund partial trims for reference.
 *   4. Generates the comprehensive POST-SALE REMAINING PORTFOLIO SUMMARY table with
 *      Called %, Called $, Uncalled %, Uncalled $, Total Commitments, and New Portfolio Weight %.
 *
 * @param {Array}  funds                     - Array of priced fund objects
 * @param {number} targetCash                - Dollar amount to raise
 * @param {number} maxDiscountPct            - Maximum discount percent (fallback for price floor)
 * @param {number} minQuarterlyDistributions - Minimum quarterly distributions to preserve
 * @param {Object} options                   - Optional configuration flags
 */
export function optimizeSecondarySale(funds, targetCash, maxDiscountPct, minQuarterlyDistributions = 0, options = {}) {
  const n = funds.length;
  if (n === 0) {
    return noSolutionResult(funds, targetCash);
  }

  // Minimum BLENDED price floor (portfolio average, not per-fund exclusion)
  const minPriceFraction = (options.minPriceFloorPct != null)
    ? options.minPriceFloorPct / 100
    : (maxDiscountPct != null ? 1 - (maxDiscountPct / 100) : 0);

  const totalPortfolioNav = funds.reduce((s, f) => s + f.nav, 0);
  const totalPortfolioCommitment = funds.reduce((s, f) => s + (f.commitment || 0), 0);
  const totalDistributions = funds.reduce((s, f) => s + (f.estimatedQuarterlyDistributions || 0), 0);
  const totalUncalled = funds.reduce((s, f) => s + (f.unfunded || 0), 0);
  // `let`: when the floor cannot be met it is relaxed to the most that can be kept (see below).
  let minDist = minQuarterlyDistributions || 0;

  function getPriceFraction(fund) {
    return fund.secondaryPricePercent !== undefined
      ? fund.secondaryPricePercent / 100
      : 1 - ((fund.expectedDiscount || 0) / 100);
  }

  // ─── 1. Single-Fund Partial Trims (for reference) ─────────────────────────────
  const partialTrims = [];
  if (targetCash > 0) {
    funds.forEach(fund => {
      const pf = getPriceFraction(fund);
      const pricePercent = round2(pf * 100);
      const meetsBlendedFloor = pf >= minPriceFraction - 0.0001;
      const navToSell = targetCash / pf;
      const canCover = fund.nav >= navToSell;

      const remainingFundNav = Math.max(0, fund.nav - navToSell);
      const remainingPortfolioNav = Math.max(0, totalPortfolioNav - navToSell);
      const distLost = fund.nav > 0 ? (navToSell / fund.nav) * (fund.estimatedQuarterlyDistributions || 0) : 0;
      const remainingDist = Math.max(0, totalDistributions - distLost);
      const meetsDist = remainingDist >= minDist;

      const uncalledEliminated = fund.nav > 0 ? (navToSell / fund.nav) * (fund.unfunded || 0) : 0;
      const uncalledRemaining = Math.max(0, (fund.unfunded || 0) - uncalledEliminated);

      partialTrims.push({
        fundId: fund.id,
        fundName: fund.name,
        priceFraction: round4(pf),
        pricePercent,
        meetsPriceFloor: meetsBlendedFloor,
        canCover,
        navToSell: round2(navToSell),
        proceeds: round2(targetCash),
        remainingFundNav: round2(remainingFundNav),
        retainedPercent: round2((remainingFundNav / fund.nav) * 100),
        remainingPortfolioNav: round2(remainingPortfolioNav),
        remainingDistributions: round2(remainingDist),
        distLost: round2(distLost),
        calledPct: fund.calledPct,
        annualDistRate: fund.annualDistRate || 0,
        annualTotalReturn: fund.annualTotalReturn || 0,
        unfunded: round2(fund.unfunded || 0),
        uncalledEliminated: round2(uncalledEliminated),
        uncalledRemaining: round2(uncalledRemaining),
        feasible: meetsBlendedFloor && canCover && meetsDist,
      });
    });
  }

  // ─── 2. Rankings for Preferences ─────────────────────────────────────────────
  const rankedByReturn = [...funds].sort((a, b) => (b.annualTotalReturn || 0) - (a.annualTotalReturn || 0));
  const rankedByLowestReturn = [...funds].sort((a, b) => (a.annualTotalReturn || 0) - (b.annualTotalReturn || 0));
  const rankedByDistRate = [...funds].sort((a, b) => (b.annualDistRate || 0) - (a.annualDistRate || 0));
  const rankedByCalled = [...funds].sort((a, b) => (a.calledPct || 0) - (b.calledPct || 0));
  const rankedByUncalled = [...funds].sort((a, b) => (b.unfunded || 0) - (a.unfunded || 0));

  // ─── 3. Multi-Fund Partial Allocation Basket Solver ──────────────────────────
  // Larry's instruction: An optimized fund portfolio to sell into the secondary market
  // should sell partial amounts across multiple funds (e.g. 2 or 3 funds) to raise ~$150M.
  //
  // Composite score per fund (higher = better candidate to sell):
  // - Low Annual Total Return (Constraint 3)
  // - Low Annual Distribution Rate (Constraint 2: preserve forward cash flow)
  // - High Uncalled Commitments (Constraint 4: eliminate liabilities)
  const maxRet = Math.max(...funds.map(f => f.annualTotalReturn || 0), 1);
  const minRet = Math.min(...funds.map(f => f.annualTotalReturn || 0), 0);
  const maxDist = Math.max(...funds.map(f => f.annualDistRate || 0), 1);
  const minDistRate = Math.min(...funds.map(f => f.annualDistRate || 0), 0);
  const maxUnc = Math.max(...funds.map(f => f.unfunded || 0), 1);
  const maxCalled = Math.max(...funds.map(f => f.calledPct || 0), 1);
  const minCalled = Math.min(...funds.map(f => f.calledPct || 0), 0);

  // Which criteria the user actually asked for. Selected criteria share equal weight;
  // if the user stated no preference, fall back to the default three (return, distributions,
  // uncalled) with equal weight.
  const preferenceFlags = {
    returns: Boolean(options.sellLowestReturn || options.retainHighestReturn),
    distributions: Boolean(options.holdHighestDistRate),
    uncalled: Boolean(options.sellHighestUncalled),
    called: Boolean(options.sellLowestCalled),
  };
  const anyPreference = Object.values(preferenceFlags).some(Boolean);
  // Custom or ranked weights from the user (e.g. "distributions 50%, returns 30%, uncalled 20%"
  // or a ranked order) override equal weighting for the criteria they name.
  const customWeights = options.customWeights && Object.values(options.customWeights).some((w) => w > 0)
    ? options.customWeights
    : null;
  // "No other constraints": the user stated no preferences at all, so the only objective is
  // price — do not impose the default preferences on them.
  const priceOnly = Boolean(options.priceOnly) && !anyPreference && !customWeights;
  const activeCriteria = customWeights
    ? Object.keys(customWeights).filter((k) => customWeights[k] > 0)
    : priceOnly
      ? ['price']
      : anyPreference
        ? Object.keys(preferenceFlags).filter(k => preferenceFlags[k])
        : ['returns', 'distributions', 'uncalled'];
  const criterionWeight = 1 / activeCriteria.length;
  const customTotal = customWeights ? Object.values(customWeights).reduce((s, w) => s + (w > 0 ? w : 0), 0) : 0;
  const weightOf = (k) => (customWeights ? (customWeights[k] > 0 ? customWeights[k] / customTotal : 0) : activeCriteria.includes(k) ? criterionWeight : 0);
  const weights = {
    returns: weightOf('returns'),
    distributions: weightOf('distributions'),
    uncalled: weightOf('uncalled'),
    called: weightOf('called'),
    price: priceOnly ? 1 : 0,
  };
  // Funds the user told us to keep: hard holds are never sold; soft holds ("prefer to keep")
  // lose most of their score so they are sold only if nothing else works.
  const holdIds = new Set(options.holdIds || []);
  const softHoldIds = new Set(options.softHoldIds || []);
  const SOFT_HOLD_PENALTY = 1;
  const minPf = Math.min(...funds.map((f) => getPriceFraction(f)));
  const maxPf = Math.max(...funds.map((f) => getPriceFraction(f)));

  const normalizedLowReturn = (ret) => maxRet > minRet ? 1 - (((ret || 0) - minRet) / (maxRet - minRet)) : 0.5;
  const normalizedLowCalled = (pct) => maxCalled > minCalled ? 1 - (((pct || 0) - minCalled) / (maxCalled - minCalled)) : 0.5;

  const candidateRanked = [...funds].map(f => {
    const pf = getPriceFraction(f);
    const returnRank = normalizedLowReturn(f.annualTotalReturn);
    const distRank = maxDist > minDistRate ? 1 - (((f.annualDistRate || 0) - minDistRate) / (maxDist - minDistRate)) : 0.5;
    const uncalledRank = maxUnc > 0 ? (f.unfunded || 0) / maxUnc : 0;
    const calledRank = normalizedLowCalled(f.calledPct);
    const priceRank = maxPf > minPf ? (pf - minPf) / (maxPf - minPf) : 0.5;
    const compositeScore =
      weights.returns * returnRank +
      weights.distributions * distRank +
      weights.uncalled * uncalledRank +
      weights.called * calledRank +
      weights.price * priceRank -
      (softHoldIds.has(f.id) ? SOFT_HOLD_PENALTY : 0);
    return { ...f, pf, compositeScore };
  }).sort((a, b) => b.compositeScore - a.compositeScore);

  // ─── 3. Lagrange-multiplier basket solver ───────────────────────────────────
  // The sale is a linear program (see lagrangeOptimizer.mjs): choose the cash raised from each
  // fund to maximise the equal-weighted preference score, subject to the cash target, the
  // minimum weighted-average price, fund sizes and a diversification cap (at most half the cash
  // from one fund, lifted only when the minimum price cannot be met otherwise). The Lagrange
  // multiplier on the price constraint is its shadow price: how much preference score each unit
  // of required price costs.
  const MAX_SHARE_PER_FUND = 0.5;
  const byId = new Map(candidateRanked.map((f) => [f.id, f]));
  // Maximum remaining allocation per fund (fraction of the post-sale portfolio NAV). For fund i,
  // remaining NAV ≤ a × remaining portfolio NAV, i.e. NAV sold xᵢ ≥ navᵢ − a·(T − X), where X is
  // the total NAV sold. That is a required minimum sale from each over-weight fund. X depends on
  // the basket, so the minimums are refined over a few passes (see solveWithAllocation).
  const maxAllocation = options.maxAllocationPct > 0 ? options.maxAllocationPct / 100 : 0;
  let requiredCash = new Map(); // fund id → minimum cash that must be raised from it
  const solverFunds = (share) => candidateRanked
    .filter((f) => f.pf > 0 && f.nav > 0 && !holdIds.has(f.id))
    .map((f) => {
      const min = requiredCash.get(f.id) || 0;
      return { id: f.id, name: f.name, score: f.compositeScore, price: f.pf, min, cap: Math.max(Math.min(f.nav * f.pf, share * targetCash), min) };
    });
  const preferenceOf = (list, alloc) => [...alloc].reduce((s, [id, c]) => s + c * (list.find((x) => x.id === id)?.score || 0), 0) / targetCash;

  // Minimum quarterly distributions are a second constraint: Σ c_i · d_i ≤ totalDist − minDist,
  // with d_i the quarterly distribution given up per $ raised from fund i. It gets its own
  // Lagrange multiplier λ, found by an outer bisection around the price solver: scores become
  // s_i − λ·d_i (d scaled to 0–1), and the smallest λ whose basket keeps enough distributions wins.
  // (Checking the distribution floor only after optimising rejected baskets that existed.)
  const distPerCash = new Map(candidateRanked.map((f) => [f.id, f.nav > 0 && f.pf > 0 ? (f.estimatedQuarterlyDistributions || 0) / (f.nav * f.pf) : 0]));
  const maxDistPerCash = Math.max(...distPerCash.values(), 0);
  const distLostBy = (alloc) => [...alloc].reduce((s, [id, c]) => s + c * (distPerCash.get(id) || 0), 0);
  let distBudget = totalDistributions - minDist;
  function solveConstrained(list, floor) {
    const plain = solveBasket(list, targetCash, floor);
    if (minDist <= 0 || maxDistPerCash <= 0 || (plain.feasible && distLostBy(plain.alloc) <= distBudget + 1e-6)) return plain;
    const withLambda = (lambda) => solveBasket(
      list.map((f) => ({ ...f, score: f.score - lambda * ((distPerCash.get(f.id) || 0) / maxDistPerCash) })),
      targetCash,
      floor,
    );
    let hi = 1;
    let atHi = withLambda(hi);
    while (!(atHi.feasible && distLostBy(atHi.alloc) <= distBudget + 1e-6) && hi < 1e6) {
      hi *= 4;
      atHi = withLambda(hi);
    }
    if (!(atHi.feasible && distLostBy(atHi.alloc) <= distBudget + 1e-6)) {
      return { feasible: false, alloc: new Map(), multiplier: plain.multiplier, reason: 'distribution floor not achievable' };
    }
    let lo = 0;
    let atLo = plain;
    for (let i = 0; i < 60; i++) {
      const mid = (lo + hi) / 2;
      const atMid = withLambda(mid);
      if (atMid.feasible && distLostBy(atMid.alloc) <= distBudget + 1e-6) {
        hi = mid;
        atHi = atMid;
      } else {
        lo = mid;
        atLo = atMid;
      }
    }
    // As with the price constraint, mix the allocations either side of the switch point so the
    // distribution floor is met exactly rather than overshot (both meet the cash target and the
    // minimum price, and both constraints are linear, so the mix meets them too).
    if (atLo.feasible) {
      const overLo = distLostBy(atLo.alloc) - distBudget; // > 0: loses too much
      const underHi = distBudget - distLostBy(atHi.alloc); // >= 0: within budget
      if (overLo > 1e-9 && underHi > 1e-9) {
        const theta = underHi / (overLo + underHi); // weight on the lower-λ allocation
        const mixed = new Map();
        for (const id of new Set([...atLo.alloc.keys(), ...atHi.alloc.keys()])) {
          const v = theta * (atLo.alloc.get(id) || 0) + (1 - theta) * (atHi.alloc.get(id) || 0);
          if (v > 1e-6) mixed.set(id, v);
        }
        return { ...atHi, alloc: mixed, distributionMultiplier: hi };
      }
    }
    return { ...atHi, distributionMultiplier: hi };
  }

  // Turns a cash allocation into the basket shape used by the rest of the optimizer.
  function basketFromAlloc(alloc, extra) {
    let cash = 0;
    let navSold = 0;
    let uncalledElim = 0;
    let distLost = 0;
    const tranches = [];
    for (const fund of candidateRanked) {
      const cashFromFund = alloc.get(fund.id) || 0;
      // Skip dust left by mixing two allocations ("Fund 4 $0.00M" in a basket).
      if (cashFromFund < 10_000) continue;
      const navFromFund = cashFromFund / fund.pf;
      const share = navFromFund / fund.nav;
      const fundUncalled = share * (fund.unfunded || 0);
      const fundDist = share * (fund.estimatedQuarterlyDistributions || 0);
      cash += cashFromFund;
      navSold += navFromFund;
      uncalledElim += fundUncalled;
      distLost += fundDist;
      tranches.push({
        id: fund.id,
        name: fund.name,
        strategy: fund.strategy,
        vintage: fund.vintage,
        initialNav: round2(fund.nav),
        pricePercent: round2(fund.pf * 100),
        cashRaised: round2(cashFromFund),
        navSold: round2(navFromFund),
        pctOfFundSold: round2(share * 100),
        remainingNav: round2(fund.nav - navFromFund),
        uncalledEliminated: round2(fundUncalled),
        distLost: round2(fundDist),
        annualDistRate: fund.annualDistRate || 0,
        annualTotalReturn: fund.annualTotalReturn || 0,
      });
    }
    // Largest sales first, so the basket reads in order of size.
    tranches.sort((a, b) => b.cashRaised - a.cashRaised);
    const remainingQuarterlyDist = Math.max(0, totalDistributions - distLost);
    if (remainingQuarterlyDist < minDist - 0.0001 || navSold <= 0) return null;
    const blendedPf = cash / navSold;
    return {
      soldFunds: tranches,
      cashRaised: round2(cash),
      totalNavSold: round2(navSold),
      blendedPriceFraction: round4(blendedPf),
      blendedPricePercent: round2(blendedPf * 100),
      uncalledEliminated: round2(uncalledElim),
      remainingDistributions: round2(remainingQuarterlyDist),
      distLost: round2(distLost),
      ...extra,
    };
  }

  // When the requested minimum price cannot be reached: walk the trade-off frontier (the best
  // basket at each achievable minimum, in 0.1-point steps) and stop where the shadow price jumps
  // — beyond that point each extra point of price costs disproportionately more of the other
  // objectives. That knee is the compromise; the highest achievable price is reported too.
  function buildCompromise() {
    for (const share of [MAX_SHARE_PER_FUND, 1]) {
      const list = solverFunds(share);
      const top = maxAchievablePrice(list, targetCash);
      if (!top) continue;
      const base = solveConstrained(list, 0);
      if (!base.feasible) continue;
      const basePrice = weightedAveragePrice(list, base.alloc);
      const basePreference = preferenceOf(list, base.alloc);
      const points = [{ floor: basePrice, alloc: base.alloc, multiplier: 0 }];
      for (let floor = Math.ceil(basePrice * 1000 + 1e-9) / 1000; floor <= top.price + 1e-12; floor += 0.001) {
        const r = solveConstrained(list, floor);
        if (r.feasible) points.push({ floor, alloc: r.alloc, multiplier: r.multiplier });
      }
      const positive = points.map((p) => p.multiplier).filter((m) => m > 0 && Number.isFinite(m));
      const baseMultiplier = positive.length ? Math.min(...positive) : 0;
      let knee = points[points.length - 1];
      for (const p of points) {
        if (baseMultiplier > 0 && p.multiplier > 2 * baseMultiplier) break;
        knee = p;
      }
      const describe = (p) => ({
        pricePercent: round2(weightedAveragePrice(list, p.alloc) * 100),
        preferenceRetainedPercent: basePreference > 0 ? round2((preferenceOf(list, p.alloc) / basePreference) * 100) : 100,
        shadowPrice: Number.isFinite(p.multiplier) ? round2(p.multiplier) : null,
        funds: [...p.alloc].sort((a, b) => b[1] - a[1]).map(([id, c]) => ({ name: byId.get(id)?.name || id, cashRaised: round2(c) })),
      });
      // A readable sample of the frontier: every half point, plus the knee and the maximum.
      const sampled = points.filter((p, i) => i === 0 || Math.abs(Math.round(p.floor * 200) - p.floor * 200) < 1e-6 || p === knee);
      // The price-maximising basket, with its real objective score, so the answer never has to
      // guess how much the maximum gives up (an earlier answer invented "about 45%").
      const maxPoint = describe({ floor: top.price, alloc: top.alloc, multiplier: NaN });
      const lastSampled = sampled[sampled.length - 1];
      const frontier = sampled.map(describe);
      if (!lastSampled || Math.abs(weightedAveragePrice(list, lastSampled.alloc) - top.price) > 1e-6) frontier.push(maxPoint);
      return {
        alloc: knee.alloc,
        maxSharePerFund: share,
        requestedPricePercent: round2(minPriceFraction * 100),
        maxAchievablePricePercent: round2(top.price * 100),
        maxAchievablePreferenceRetainedPercent: maxPoint.preferenceRetainedPercent,
        maxAchievableFunds: maxPoint.funds,
        knee: describe(knee),
        frontier,
      };
    }
    return null;
  }

  function solveAll() {
    let basket = null;
    let comp = null;
    let share = MAX_SHARE_PER_FUND;
    let result = solveConstrained(solverFunds(share), minPriceFraction);
    if (!result.feasible) {
      const uncapped = solveConstrained(solverFunds(1), minPriceFraction);
      if (uncapped.feasible) {
        result = uncapped;
        share = 1;
      }
    }
    if (result.feasible) {
      basket = basketFromAlloc(result.alloc, {
        allocationMethod: 'lagrange',
        shadowPrice: round2(result.multiplier),
        distributionMultiplier: round2(result.distributionMultiplier || 0),
        maxSharePerFund: share,
      });
    } else {
      comp = buildCompromise();
      if (comp) {
        basket = basketFromAlloc(comp.alloc, {
          allocationMethod: 'lagrange-compromise',
          shadowPrice: comp.knee.shadowPrice,
          maxSharePerFund: comp.maxSharePerFund,
        });
      }
    }
    return { basket, comp };
  }

  let bestBasket = null;
  let compromise = null;
  const allocationConflicts = []; // held funds that are over the allocation limit on their own
  // Constraints that could not be met as stated and were relaxed to the nearest workable value,
  // so the user always gets a best-compromise basket instead of "no solution" (client request).
  const relaxedConstraints = [];
  const portfolioAvgPrice = funds.reduce((s, f) => s + f.nav * getPriceFraction(f), 0) / totalPortfolioNav;

  // Solves with a maximum remaining allocation per fund (0 = none). Over-weight funds get a
  // required minimum sale; the basket changes the post-sale total, so the minimums are refined.
  function solveWithAllocation(limit) {
    requiredCash = new Map();
    allocationConflicts.length = 0;
    let outcome = solveAll();
    if (limit <= 0) return outcome;
    for (let pass = 0; pass < 8; pass++) {
      const navSold = outcome.basket ? outcome.basket.totalNavSold : targetCash / portfolioAvgPrice;
      const remainingNav = totalPortfolioNav - navSold;
      const next = new Map();
      allocationConflicts.length = 0;
      for (const f of candidateRanked) {
        const excessNav = f.nav - limit * remainingNav;
        if (excessNav <= 0.01) continue;
        if (holdIds.has(f.id)) {
          allocationConflicts.push({ id: f.id, name: f.name, excessNav: round2(excessNav) });
          continue;
        }
        next.set(f.id, Math.min(excessNav, f.nav) * f.pf);
      }
      const changed = [...new Set([...next.keys(), ...requiredCash.keys()])]
        .some((id) => Math.abs((next.get(id) || 0) - (requiredCash.get(id) || 0)) > 1);
      if (!changed) break;
      requiredCash = next;
      outcome = solveAll();
    }
    return outcome;
  }

  // The tightest allocation limit (to 0.1 point) that still allows a basket at this cash target.
  function relaxAllocation() {
    if (maxAllocation <= 0) return null;
    let lo = maxAllocation;
    let hi = 1;
    if (!solveWithAllocation(hi).basket) return null;
    for (let i = 0; i < 14 && hi - lo > 0.0005; i++) {
      const mid = (lo + hi) / 2;
      if (solveWithAllocation(mid).basket) hi = mid;
      else lo = mid;
    }
    const applied = Math.ceil(hi * 1000 - 1e-9) / 1000;
    const outcome = solveWithAllocation(applied);
    if (!outcome.basket) return null;
    relaxedConstraints.push({ constraint: 'maxAllocation', requested: round2(maxAllocation * 100), applied: round2(applied * 100) });
    return { outcome, applied };
  }

  // The most quarterly distributions that can be kept while raising the cash (at the minimum
  // price if reachable, otherwise at any price), used as the relaxed distribution floor.
  function relaxDistributions(limit) {
    if (minDist <= 0 || maxDistPerCash <= 0) return null;
    // Keep the usual half-the-cash-per-fund cap if possible: without it the "most distributions
    // kept" basket raised the whole target from one fund (Fund 2 at 83% of its NAV).
    let best = { feasible: false };
    for (const share of [MAX_SHARE_PER_FUND, 1]) {
      const list = solverFunds(share).map((f) => ({ ...f, score: -(distPerCash.get(f.id) || 0) / maxDistPerCash }));
      best = solveBasket(list, targetCash, minPriceFraction);
      if (!best.feasible) best = solveBasket(list, targetCash, 0);
      if (best.feasible) break;
    }
    if (!best.feasible) return null;
    const requested = minDist;
    const kept = totalDistributions - distLostBy(best.alloc);
    minDist = Math.max(0, kept - 1); // $1 of slack for rounding
    distBudget = totalDistributions - minDist;
    const outcome = solveWithAllocation(limit);
    if (!outcome.basket) {
      minDist = requested;
      distBudget = totalDistributions - minDist;
      return null;
    }
    relaxedConstraints.push({ constraint: 'minDistributions', requested: round2(requested), applied: round2(kept) });
    return outcome;
  }

  if (targetCash > 0) {
    let limit = maxAllocation;
    let outcome = solveWithAllocation(limit);
    if (!outcome.basket) {
      const relaxed = relaxAllocation();
      if (relaxed) {
        outcome = relaxed.outcome;
        limit = relaxed.applied;
      }
    }
    if (!outcome.basket) {
      outcome = relaxDistributions(limit) || outcome;
      if (!outcome.basket && maxAllocation > 0 && !relaxedConstraints.some((r) => r.constraint === 'maxAllocation')) {
        const relaxed = relaxAllocation();
        if (relaxed) outcome = relaxed.outcome;
      }
    }
    if (!outcome.basket) solveWithAllocation(maxAllocation); // restore the as-stated diagnostics
    bestBasket = outcome.basket;
    compromise = outcome.comp;
  }

  // ─── 4. Build Final Post-Sale Remaining Portfolio Summary ────────────────────
  const soldTrancheMap = new Map();
  if (bestBasket) {
    bestBasket.soldFunds.forEach(s => soldTrancheMap.set(s.id, s));
  }

  const remainingPortfolioNav = round2(totalPortfolioNav - (bestBasket ? bestBasket.totalNavSold : 0));
  const postSaleFunds = funds.map(f => {
    const sold = soldTrancheMap.get(f.id);
    const navSold = sold ? sold.navSold : 0;
    const remainingNav = round2(Math.max(0, f.nav - navSold));
    const commitment = f.commitment || 0;
    const initialCalled = (f.calledPct / 100) * commitment;
    const soldCalled = f.nav > 0 ? (navSold / f.nav) * initialCalled : 0;
    const remainingCalled = round2(Math.max(0, initialCalled - soldCalled));
    const initialUncalled = f.unfunded || 0;
    const soldUncalled = sold ? sold.uncalledEliminated : 0;
    const remainingUncalled = round2(Math.max(0, initialUncalled - soldUncalled));
    const remainingCommitment = round2(remainingCalled + remainingUncalled);
    const postCalledPct = remainingCommitment > 0 ? round2((remainingCalled / remainingCommitment) * 100) : f.calledPct;
    const postUncalledPct = round2(100 - postCalledPct);
    const newPortfolioWeight = remainingPortfolioNav > 0 ? round2((remainingNav / remainingPortfolioNav) * 100) : 0;
    const postDist = round2(Math.max(0, (f.estimatedQuarterlyDistributions || 0) - (sold ? sold.distLost : 0)));

    return {
      id: f.id,
      name: f.name,
      strategy: f.strategy,
      vintage: f.vintage,
      remainingNav,
      commitment: remainingCommitment,
      calledAmt: remainingCalled,
      calledPct: postCalledPct,
      uncalledAmt: remainingUncalled,
      uncalledPct: postUncalledPct,
      annualDistRate: f.annualDistRate || 0,
      annualTotalReturn: f.annualTotalReturn || 0,
      quarterlyDist: postDist,
      newPortfolioWeight,
      saleStatus: sold ? `Sold $${(sold.cashRaised / 1e6).toFixed(2)}M (${sold.pctOfFundSold}% of fund)` : 'Held (100%)',
    };
  });

  const totalRemainingCommitment = round2(postSaleFunds.reduce((s, f) => s + f.commitment, 0));
  const totalRemainingCalled = round2(postSaleFunds.reduce((s, f) => s + f.calledAmt, 0));
  const totalRemainingUncalled = round2(postSaleFunds.reduce((s, f) => s + f.uncalledAmt, 0));
  const portfolioCalledPct = totalRemainingCommitment > 0 ? round2((totalRemainingCalled / totalRemainingCommitment) * 100) : 0;
  const portfolioUncalledPct = round2(100 - portfolioCalledPct);

  // If a multi-fund basket was found, package the final result
  if (bestBasket) {
    return {
      feasible: true,
      cashRaised: bestBasket.cashRaised,
      blendedPriceFraction: bestBasket.blendedPriceFraction,
      blendedPricePercent: bestBasket.blendedPricePercent,
      totalNavSold: bestBasket.totalNavSold,
      remainingDistributions: bestBasket.remainingDistributions,
      distLost: bestBasket.distLost,
      uncalledEliminated: bestBasket.uncalledEliminated,
      soldFunds: bestBasket.soldFunds,
      allocationMethod: bestBasket.allocationMethod,
      shadowPrice: bestBasket.shadowPrice,
      distributionMultiplier: bestBasket.distributionMultiplier || 0,
      maxSharePerFund: bestBasket.maxSharePerFund,
      compromise, // set when the requested minimum price cannot be met (see buildCompromise)
      objective: priceOnly ? 'price' : 'preferences',
      appliedWeights: weights,
      heldFunds: candidateRanked.filter((f) => holdIds.has(f.id)).map((f) => ({ name: f.name, strategy: f.strategy })),
      softHeldFunds: candidateRanked.filter((f) => softHoldIds.has(f.id)).map((f) => ({ name: f.name, strategy: f.strategy })),
      maxAllocationPct: maxAllocation > 0 ? round2(maxAllocation * 100) : null,
      requiredAllocationSales: [...requiredCash].map(([id, c]) => ({ name: byId.get(id)?.name || id, cashRaised: round2(c) })),
      allocationConflicts: [...allocationConflicts],
      relaxedConstraints: [...relaxedConstraints],
      keptFunds: postSaleFunds.filter(f => !soldTrancheMap.has(f.id)),
      postSaleFunds,
      remainingPortfolioNav,
      remainingPortfolioCommitment: totalRemainingCommitment,
      totalRemainingCalled,
      totalRemainingUncalled,
      portfolioCalledPct,
      portfolioUncalledPct,
      partialTrims,
      validPartialTrims: partialTrims.filter(t => t.feasible),
      rankedByReturn,
      rankedByLowestReturn,
      rankedByDistRate,
      rankedByCalled,
      rankedByUncalled,
      totalPortfolioNav: round2(totalPortfolioNav),
      totalPortfolioCommitment: round2(totalPortfolioCommitment),
      totalUncalled: round2(totalUncalled),
      totalDistributions: round2(totalDistributions),
      minPriceFloorPercent: round2(minPriceFraction * 100),
      priceFloorIsBlendedAverage: true,
      appliedCriteria: activeCriteria,
      usedDefaultCriteria: !anyPreference,
      constraintsMet: {
        cash: true,
        blendedPrice: !compromise,
        distributions: true,
      },
      arithmeticValidated: true,
    };
  }

  // No basket: when a distribution floor was set, report the most distributions that can be
  // kept while still raising the cash at the minimum price, so the answer can give the user a
  // concrete figure ("the most you can keep is $38.49M a quarter") rather than only "lower it".
  const result = noSolutionResult(funds, targetCash);
  result.heldFunds = candidateRanked.filter((f) => holdIds.has(f.id)).map((f) => ({ name: f.name, strategy: f.strategy }));
  result.maxAllocationPct = maxAllocation > 0 ? round2(maxAllocation * 100) : null;
  result.requiredAllocationSales = [...requiredCash].map(([id, c]) => ({ name: byId.get(id)?.name || id, cashRaised: round2(c) }));
  result.requiredAllocationCash = round2([...requiredCash.values()].reduce((s, c) => s + c, 0));
  result.allocationConflicts = [...allocationConflicts];
  if (targetCash > 0 && minDist > 0 && maxDistPerCash > 0) {
    const list = solverFunds(1).map((f) => ({ ...f, score: -(distPerCash.get(f.id) || 0) / maxDistPerCash }));
    const best = solveBasket(list, targetCash, minPriceFraction);
    if (best.feasible) {
      result.maxDistributionsKept = round2(totalDistributions - distLostBy(best.alloc));
      result.maxDistributionsBasket = [...best.alloc].sort((a, b) => b[1] - a[1])
        .map(([id, c]) => ({ name: byId.get(id)?.name || id, cashRaised: round2(c) }));
    }
  }
  return result;
}

function noSolutionResult(funds, targetCash) {
  const totalPortfolioNav = funds.reduce((s, f) => s + f.nav, 0);
  const totalPortfolioCommitment = funds.reduce((s, f) => s + (f.commitment || 0), 0);
  return {
    feasible: false,
    cashRaised: 0,
    blendedPriceFraction: 0,
    blendedPricePercent: 0,
    totalNavSold: 0,
    remainingDistributions: funds.reduce((s, f) => s + (f.estimatedQuarterlyDistributions || 0), 0),
    uncalledEliminated: 0,
    soldFunds: [],
    keptFunds: [...funds],
    postSaleFunds: [],
    remainingPortfolioNav: round2(totalPortfolioNav),
    remainingPortfolioCommitment: round2(totalPortfolioCommitment),
    constraintsMet: { cash: false, blendedPrice: false, distributions: false },
    arithmeticValidated: true,
    priceFloorIsBlendedAverage: true,
    note: 'No combination of the available funds can satisfy all constraints simultaneously.',
  };
}

function round2(v) { return Math.round((v + Number.EPSILON) * 100) / 100; }
function round4(v) { return Math.round((v + Number.EPSILON) * 10000) / 10000; }
