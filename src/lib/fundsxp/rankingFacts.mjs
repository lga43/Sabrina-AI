/**
 * Precomputed ranking facts for an attached portfolio.
 *
 * Given only sorted lists, the model misstated ranks in its own prose ("Funds 2 and 4 have the
 * two lowest Annual Distribution Rates" when Fund 8's 4% sits between them; "Fund 2 returns the
 * most capital per dollar of NAV" when it is mid-table). These lines state each fund's rank on
 * every objective, with ties, so the model quotes them instead of deriving them.
 */

const METRICS = [
  {
    key: 'return',
    label: 'Annual Total Return',
    value: (f) => Number(f.annualTotalReturn) || 0,
    format: (v) => `${v}%`,
    order: 'lowest',
  },
  {
    key: 'dist',
    label: 'Annual Distribution Rate',
    value: (f) => Number(f.annualDistRate) || 0,
    format: (v) => `${v}%`,
    order: 'lowest',
  },
  {
    key: 'uncalled',
    label: 'Uncalled Commitment',
    value: (f) => Number(f.unfunded) || 0,
    format: (v) => `$${(v / 1e6).toFixed(1)}M`,
    order: 'highest',
  },
  {
    key: 'price',
    label: 'Secondary Median Price Estimate',
    value: (f) => (f.secondaryPricePercent !== undefined ? Number(f.secondaryPricePercent) : 100 - (Number(f.expectedDiscount) || 0)),
    format: (v) => `${v.toFixed(2)}% of NAV`,
    order: 'highest',
  },
];

function ordinal(n) {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

const fundLabel = (f) => f.name || f.id;

/**
 * Rank of `fund` counted from the nearer end ("2nd lowest" rather than "9th highest"), with the
 * funds strictly ahead of it in that direction and the funds tied with it.
 */
function rankOf(fund, funds, metric) {
  const v = metric.value(fund);
  const lower = funds.filter((g) => metric.value(g) < v);
  const higher = funds.filter((g) => metric.value(g) > v);
  const tied = funds.filter((g) => g !== fund && metric.value(g) === v);
  const fromPreferred = metric.order === 'lowest' ? lower : higher;
  const fromOther = metric.order === 'lowest' ? higher : lower;
  const useOther = fromOther.length < fromPreferred.length;
  const direction = useOther ? (metric.order === 'lowest' ? 'highest' : 'lowest') : metric.order;
  const ahead = useOther ? fromOther : fromPreferred;
  return { rank: ahead.length + 1, ahead, tied, value: v, direction };
}

function rankPhrase(fund, funds, metric) {
  const { rank, ahead, tied, value, direction } = rankOf(fund, funds, metric);
  const position = tied.length ? `tied ${rank === 1 ? '' : `${ordinal(rank)} `}${direction}` : `${rank === 1 ? '' : `${ordinal(rank)} `}${direction}`;
  let text = `${metric.label} ${metric.format(value)} — ${position} of ${funds.length}`;
  if (tied.length) text += ` (with ${tied.map(fundLabel).join(', ')})`;
  if (ahead.length && ahead.length <= 3) {
    text += ` (${direction === 'lowest' ? 'lower' : 'higher'}: ${ahead.map((g) => `${fundLabel(g)} ${metric.format(metric.value(g))}`).join(', ')})`;
  }
  return text;
}

/**
 * The `count` most extreme funds on a metric, e.g. "the 2 lowest Annual Distribution Rates".
 * Funds tied with the last one included are listed too, so a tie is never hidden.
 */
function extremesSentence(funds, metric, count) {
  const sorted = [...funds].sort((a, b) =>
    metric.order === 'lowest' ? metric.value(a) - metric.value(b) : metric.value(b) - metric.value(a));
  const cutoff = metric.value(sorted[Math.min(count, sorted.length) - 1]);
  const top = sorted.filter((g, i) => i < count || metric.value(g) === cutoff);
  const word = count === 1 ? '' : `${count} `;
  const plural = count === 1 ? '' : 's';
  const tieNote = top.length > count ? ` (tie at ${metric.format(cutoff)}, so ${top.length} funds qualify)` : '';
  return `The ${word}${metric.order} ${metric.label}${plural}: ${top.map((g) => `${fundLabel(g)} (${metric.format(metric.value(g))})`).join(', ')}${tieNote}.`;
}

const priceOf = (f) => METRICS.find((m) => m.key === 'price').value(f);

/** Fund age in whole years since vintage, or null when the vintage is missing. */
function ageOf(fund, currentYear) {
  const vintage = Number(fund.vintage);
  return Number.isFinite(vintage) && vintage > 1900 && vintage <= currentYear ? currentYear - vintage : null;
}

/**
 * Text block for the system prompt. `soldIds` marks the optimizer's basket so each line says
 * whether the fund is being sold or held.
 */
export function describeFundRankings(funds, soldIds = new Set(), currentYear = new Date().getFullYear()) {
  if (!Array.isArray(funds) || funds.length === 0) return '';
  const lines = ['\nVERIFIED RANKING FACTS (use these exact ranks; do not derive your own):'];
  for (const fund of funds) {
    // "kept", not "held": "held" now means a fund the user told us never to sell.
    const status = soldIds.size === 0 ? '' : soldIds.has(fund.id) ? ' [SOLD in basket]' : ' [kept]';
    const age = ageOf(fund, currentYear);
    const ageText = age === null ? '' : ` | Vintage ${fund.vintage}, ${age} years old`;
    lines.push(`- ${fundLabel(fund)}${status}: ${METRICS.map((m) => rankPhrase(fund, funds, m)).join(' | ')}${ageText}`);
  }
  for (const metric of METRICS) {
    lines.push(extremesSentence(funds, metric, 1));
    lines.push(extremesSentence(funds, metric, 2));
  }

  // Ages: a summary answer called 5-8 year-old funds "well past the 10-year mark".
  const aged = funds.map((f) => ({ f, age: ageOf(f, currentYear) })).filter((x) => x.age !== null);
  if (aged.length) {
    const tenPlus = aged.filter((x) => x.age >= 10);
    lines.push(`Funds 10 or more years past vintage (as of ${currentYear}): ${tenPlus.length ? tenPlus.map((x) => `${fundLabel(x.f)} (${x.age} years)`).join(', ') : 'none'}. Every other fund is under 10 years old.`);
  }
  // Price thresholds: a summary answer put Fund 8 (84.75%) "below the 80% floor".
  for (const threshold of [80, 85, 90, 95]) {
    const below = funds.filter((f) => priceOf(f) < threshold);
    lines.push(`Priced below ${threshold}% of NAV on its own: ${below.length ? below.map((f) => `${fundLabel(f)} (${priceOf(f).toFixed(2)}%)`).join(', ') : 'none'}.`);
  }

  lines.push(
    'RANKING RULES: Every statement that a fund is the lowest, highest, second-lowest, among the lowest, or better/worse than another fund on an objective must match the facts above, including ties. ' +
    'Say "among the lowest" or "among the highest" only for a fund ranked in the bottom or top three on that objective; describe middle ranks as middle ranks. ' +
    'Never say a fund is better or weaker "on every objective" unless the facts show it on each one; when two funds trade off, say which objective favours which. ' +
    'Only claims about the Secondary Median Price Estimate rank describe how much cash a fund returns per dollar of NAV. ' +
    'Use the ages and price thresholds above for any statement about fund age or about funds above or below a price level.',
  );
  return `${lines.join('\n')}\n`;
}
