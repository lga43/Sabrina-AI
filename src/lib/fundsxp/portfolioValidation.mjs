import { estimatePortfolioPricing } from './pricingCalculator.mjs';

/**
 * The browser sends back the portfolio that /api/parse-file extracted, and the prompt presents
 * it to the model as ground-truth arithmetic. It must not be trusted as-is: a modified or
 * corrupted payload could carry made-up prices, NaN values or thousands of rows.
 *
 * This keeps only the raw input fields the parsers produce, checks each one, and then re-prices
 * every fund on the server, so prices and proceeds always come from the server's own formulas.
 */

export const MAX_PORTFOLIO_FUNDS = 200;
const MAX_TEXT_LENGTH = 200;
const MAX_DOLLARS = 1e13; // $10 trillion; anything larger is not a real fund position

function cleanText(value) {
  if (typeof value !== 'string' && typeof value !== 'number') return undefined;
  const text = String(value).replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, MAX_TEXT_LENGTH);
  return text || undefined;
}

function cleanNumber(value, { min = -Infinity, max = Infinity } = {}) {
  const n = typeof value === 'string' ? Number(value.replace(/[,$%\s]/g, '')) : value;
  if (typeof n !== 'number' || !Number.isFinite(n)) return undefined;
  if (n < min || n > max) return undefined;
  return n;
}

/**
 * @param {unknown} raw - portfolio array as received from the client
 * @returns {{ funds: Array<object>, rejectedCount: number } | null} null when nothing usable
 */
export function sanitizePortfolio(raw) {
  if (!Array.isArray(raw) || raw.length === 0) return null;

  const currentYear = new Date().getFullYear();
  const funds = [];
  let rejectedCount = 0;

  for (const item of raw.slice(0, MAX_PORTFOLIO_FUNDS)) {
    if (!item || typeof item !== 'object') {
      rejectedCount++;
      continue;
    }

    const nav = cleanNumber(item.nav, { min: 0, max: MAX_DOLLARS });
    if (nav === undefined || nav <= 0) {
      rejectedCount++;
      continue;
    }

    const commitment = cleanNumber(item.commitment, { min: 0, max: MAX_DOLLARS }) ?? 0;
    let calledPct = cleanNumber(item.calledPct, { min: 0, max: 100 });
    let called = cleanNumber(item.called, { min: 0, max: MAX_DOLLARS });
    if (calledPct === undefined && called !== undefined && commitment > 0) {
      calledPct = Math.min(100, (called / commitment) * 100);
    }
    if (called === undefined && calledPct !== undefined) {
      called = (calledPct / 100) * commitment;
    }
    const unfunded = cleanNumber(item.unfunded, { min: 0, max: MAX_DOLLARS })
      ?? Math.max(0, commitment - (called ?? commitment));

    funds.push({
      id: cleanText(item.id) ?? `Fund ${funds.length + 1}`,
      name: cleanText(item.name) ?? cleanText(item.id) ?? `Fund ${funds.length + 1}`,
      sponsor: cleanText(item.sponsor),
      strategy: cleanText(item.strategy),
      region: cleanText(item.region),
      vintage: cleanNumber(item.vintage, { min: 1950, max: currentYear + 1 }),
      commitment,
      called: called ?? 0,
      calledPct,
      distributions: cleanNumber(item.distributions, { min: 0, max: MAX_DOLLARS }) ?? 0,
      annualDistRate: cleanNumber(item.annualDistRate, { min: 0, max: 100 }),
      estimatedQuarterlyDistributions: cleanNumber(item.estimatedQuarterlyDistributions, { min: 0, max: MAX_DOLLARS }),
      nav,
      unfunded,
      annualTotalReturn: cleanNumber(item.annualTotalReturn, { min: -100, max: 1000 }),
    });
  }

  rejectedCount += Math.max(0, raw.length - MAX_PORTFOLIO_FUNDS);
  if (funds.length === 0) return null;

  // Re-price on the server: client-supplied prices, discounts and proceeds are discarded.
  return { funds: estimatePortfolioPricing(funds), rejectedCount };
}
