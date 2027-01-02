/**
 * Lagrange-multiplier solver for the secondary-sale basket.
 *
 * The sale is a linear program in the cash c_i raised from each fund i:
 *
 *   maximise   Σ c_i · s_i                     (s_i = the fund's preference score per $ raised)
 *   subject to Σ c_i = C                       (raise the cash target)
 *              Σ c_i · (1 − f / p_i) ≥ 0       (weighted-average price ≥ minimum f; p_i = price)
 *              0 ≤ c_i ≤ cap_i                 (fund size, and a per-fund diversification cap)
 *
 * The price constraint is moved into the objective with a Lagrange multiplier μ ≥ 0:
 *   L(c, μ) = Σ c_i · (s_i + μ · g_i),  g_i = 1 − f / p_i.
 * For a fixed μ the best allocation fills funds in order of s_i + μ·g_i. Raising μ trades
 * preference score for price. The smallest μ whose allocation meets the minimum price, mixed
 * with the allocation just below it so the constraint holds with equality, is the exact optimum.
 * μ itself is the "shadow price": how much preference score each unit of required price costs.
 */

const EPS = 1e-9;

/**
 * Greedy fill for a fixed multiplier: each fund's required minimum first (f.min, e.g. to bring
 * an over-weight fund under an allocation limit), then highest adjusted score first, up to each
 * fund's cap.
 */
function fillForMultiplier(funds, cash, mu, floor) {
  const alloc = new Map();
  let left = cash;
  for (const f of funds) {
    const m = Math.min(f.min || 0, f.cap);
    if (m > EPS) {
      alloc.set(f.id, m);
      left -= m;
    }
  }
  const order = [...funds].sort((a, b) => {
    const ka = a.score + mu * (1 - floor / a.price);
    const kb = b.score + mu * (1 - floor / b.price);
    return kb - ka || b.price - a.price;
  });
  for (const f of order) {
    if (left <= EPS) break;
    const room = f.cap - (alloc.get(f.id) || 0);
    const take = Math.min(left, room);
    if (take > EPS) alloc.set(f.id, (alloc.get(f.id) || 0) + take);
    left -= take;
  }
  return { alloc, unfilled: Math.max(0, left) };
}

function priceSlack(funds, alloc, floor) {
  let slack = 0;
  for (const f of funds) slack += (alloc.get(f.id) || 0) * (1 - floor / f.price);
  return slack;
}

function blend(a, b, theta) {
  const out = new Map();
  for (const id of new Set([...a.keys(), ...b.keys()])) {
    const v = theta * (a.get(id) || 0) + (1 - theta) * (b.get(id) || 0);
    if (v > 1e-6) out.set(id, v);
  }
  return out;
}

/**
 * @param funds  [{ id, score, price (fraction of NAV), cap (max cash from this fund) }]
 * @param cash   cash target C
 * @param floor  minimum weighted-average price as a fraction (0 = no minimum)
 * @returns { feasible, alloc: Map<id, cash>, multiplier, reason? }
 */
export function solveBasket(funds, cash, floor = 0) {
  const usable = funds.filter((f) => f.price > 0 && f.cap > EPS);
  const capacity = usable.reduce((s, f) => s + f.cap, 0);
  if (cash <= 0) return { feasible: false, alloc: new Map(), multiplier: 0, reason: 'no cash target' };
  if (capacity < cash - 1e-6) return { feasible: false, alloc: new Map(), multiplier: 0, reason: 'not enough NAV' };
  const required = usable.reduce((s, f) => s + Math.min(f.min || 0, f.cap), 0);
  if (required > cash + 1e-6) return { feasible: false, alloc: new Map(), multiplier: 0, reason: 'required sales exceed the cash target' };

  const atZero = fillForMultiplier(usable, cash, 0, floor);
  if (floor <= 0 || priceSlack(usable, atZero.alloc, floor) >= -1e-9) {
    return { feasible: true, alloc: atZero.alloc, multiplier: 0 };
  }

  // Price-maximising allocation (μ → ∞). If even that misses the minimum, it is infeasible.
  let hi = 1;
  let atHi = fillForMultiplier(usable, cash, hi, floor);
  while (priceSlack(usable, atHi.alloc, floor) < -1e-9 && hi < 1e9) {
    hi *= 4;
    atHi = fillForMultiplier(usable, cash, hi, floor);
  }
  if (priceSlack(usable, atHi.alloc, floor) < -1e-9) {
    return { feasible: false, alloc: new Map(), multiplier: Infinity, reason: 'minimum price not achievable' };
  }

  // Bisection on μ, then mix the two bracketing allocations so the constraint is exactly met.
  let lo = 0;
  let atLo = atZero;
  for (let i = 0; i < 100; i++) {
    const mid = (lo + hi) / 2;
    const atMid = fillForMultiplier(usable, cash, mid, floor);
    if (priceSlack(usable, atMid.alloc, floor) >= -1e-9) {
      hi = mid;
      atHi = atMid;
    } else {
      lo = mid;
      atLo = atMid;
    }
  }
  const sHi = priceSlack(usable, atHi.alloc, floor);
  const sLo = priceSlack(usable, atLo.alloc, floor);
  const theta = sHi - sLo > EPS ? sHi / (sHi - sLo) : 0; // weight on the lower-μ allocation
  return { feasible: true, alloc: blend(atLo.alloc, atHi.alloc, theta), multiplier: hi };
}

/** Highest weighted-average price any allocation can reach for this cash target, with its basket. */
export function maxAchievablePrice(funds, cash) {
  const usable = [...funds].filter((f) => f.price > 0 && f.cap > EPS);
  const required = usable.reduce((s, f) => s + Math.min(f.min || 0, f.cap), 0);
  if (required > cash + 1e-6) return null;
  // Required minimums first, then the highest-priced funds.
  const { alloc, unfilled } = fillForMultiplier(usable.map((f) => ({ ...f, score: 0 })), cash, 1, 0);
  if (unfilled > 1e-6) return null;
  return { price: weightedAveragePrice(usable, alloc), alloc };
}

export function weightedAveragePrice(funds, alloc) {
  let cash = 0;
  let nav = 0;
  for (const f of funds) {
    const c = alloc.get(f.id) || 0;
    cash += c;
    nav += c / f.price;
  }
  return nav > 0 ? cash / nav : 0;
}
