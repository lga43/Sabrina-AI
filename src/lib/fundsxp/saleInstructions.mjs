/**
 * Reads portfolio-sale instructions that change the optimization model itself:
 *   - funds to hold (never sell) or prefer to keep, by fund name or strategy
 *     ("hold the buyout funds", "don't sell Fund 9", "prefer to keep venture")
 *   - custom or ranked weights for the preferences
 *     ("weights: distributions 50%, returns 30%, uncalled 20%",
 *      "rank: 1) distributions 2) returns 3) uncalled", "distributions twice as important as returns")
 *   - "no other constraints": the minimum price is the only objective
 *   - a maximum remaining allocation per fund ("maximum allocation per fund is 20% of the portfolio")
 */

const CRITERIA = {
  returns: /\b(?:annual\s+total\s+returns?|total\s+returns?|returns?)\b/i,
  distributions: /\bdistributions?\b/i,
  uncalled: /\b(?:uncalled|unfunded)\b/i,
};

const HOLD_VERB = /\b(?:hold|keep|retain|protect|preserve|exclude|excluding|except|don'?t\s+sell|do\s+not\s+sell|not\s+sell|never\s+sell)\b/i;
const SOFT = /\b(?:prefer(?:ably)?|ideally|if\s+possible|try\s+to|would\s+like\s+to)\b/i;
// "hold funds with the highest Annual Distribution Rate" is a preference, not a hold.
const PREFERENCE_PHRASE = /\b(?:highest|lowest|with\s+the|funds\s+with|largest|smallest)\b/i;

function clauses(text) {
  return String(text || '')
    .split(/[.;\n]|\s\d\)\s|\(\d\)|\band\b(?=\s+\d\))/i)
    .map((c) => c.trim())
    .filter(Boolean);
}

function strategyFamily(strategy) {
  const s = String(strategy || '').toLowerCase().replace(/[-_]/g, ' ').trim();
  const twoWord = ['real estate', 'natural resources', 'distressed debt', 'global macro', 'private credit', 'venture debt', 'fund of funds'];
  return twoWord.find((w) => s.startsWith(w)) || s.split(/\s+/)[0] || '';
}

/** Funds named in a clause, by "Fund N"-style name or by strategy family (e.g. "buyout"). */
function fundsInClause(clause, funds) {
  const lower = clause.toLowerCase();
  const hits = new Set();
  for (const f of funds) {
    const name = String(f.name || f.id || '').toLowerCase();
    if (name && new RegExp(`\\b${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`).test(lower)) hits.add(f.id);
    const family = strategyFamily(f.strategy);
    if (family.length > 3 && new RegExp(`\\b${family}\\b`).test(lower)) hits.add(f.id);
  }
  return hits;
}

export function parseHolds(text, funds = []) {
  const holdIds = new Set();
  const softHoldIds = new Set();
  const verbs = new RegExp(HOLD_VERB.source, 'gi');
  for (const clause of clauses(text)) {
    // Each hold verb governs the words up to the next hold verb, so "prefer to keep venture and
    // do not sell Fund 9" is a soft hold on venture and a hard hold on Fund 9.
    const matches = [...clause.matchAll(verbs)];
    matches.forEach((m, i) => {
      const segment = clause.slice(m.index, i + 1 < matches.length ? matches[i + 1].index : clause.length);
      if (PREFERENCE_PHRASE.test(segment)) return;
      const lead = clause.slice(Math.max(0, m.index - 25), m.index);
      for (const id of fundsInClause(segment, funds)) (SOFT.test(lead) ? softHoldIds : holdIds).add(id);
    });
  }
  for (const id of holdIds) softHoldIds.delete(id);
  return { holdIds: [...holdIds], softHoldIds: [...softHoldIds] };
}

export function parseMaxAllocation(text) {
  const t = String(text || '');
  const patterns = [
    /(?:maximum|max|no\s+more\s+than|at\s+most|capped?\s+at|limit(?:ed)?\s+to|not\s+exceed)[^.;\n]{0,80}?(?:allocation|weight(?:ing)?|exposure|concentration)[^.;\n]{0,60}?(\d+(?:\.\d+)?)\s*%/i,
    /(?:allocation|weight(?:ing)?|exposure|concentration)[^.;\n]{0,50}?(?:per|for\s+each|of\s+any|to\s+any|in\s+any)\s+(?:single\s+)?fund[^.;\n]{0,50}?(\d+(?:\.\d+)?)\s*%/i,
    /no\s+(?:single\s+)?fund[^.;\n]{0,50}?(?:more\s+than|above|over|exceed(?:s|ing)?)\s*(\d+(?:\.\d+)?)\s*%/i,
  ];
  for (const re of patterns) {
    const m = t.match(re);
    if (m) {
      const pct = Number(m[1]);
      if (pct > 0 && pct < 100) return pct;
    }
  }
  return null;
}

export function parsePriceOnly(text) {
  return /\bno\s+other\s+(?:constraints?|preferences?|objectives?|requirements?)\b|\bonly\s+constraint\b|\bprice\s+only\b/i.test(String(text || ''));
}

export function parseCustomWeights(text) {
  const t = String(text || '');
  const found = (re, s) => { const m = s.match(re); return m ? m.index : -1; };

  // Explicit percentages, when the user talks about weights.
  if (/\bweight/i.test(t)) {
    const weights = {};
    for (const [key, re] of Object.entries(CRITERIA)) {
      const after = t.match(new RegExp(`${re.source}[^,;.\\n%]{0,25}?(\\d+(?:\\.\\d+)?)\\s*%`, 'i'));
      const before = t.match(new RegExp(`(\\d+(?:\\.\\d+)?)\\s*%\\s*(?:weight(?:ing)?\\s*)?(?:on|for|to)\\s+(?:the\\s+)?${re.source}`, 'i'));
      const pct = Number((before && before[1]) || (after && after[1]));
      if (pct > 0) weights[key] = pct;
    }
    if (Object.keys(weights).length >= 2) return weights;
  }

  // "X twice (or three times) as important as Y".
  const times = t.match(/(\w[\w\s]{0,40}?)\s+(?:is\s+|are\s+)?(twice|two times|three times|3x|2x)\s+as\s+important\s+as\s+(?:the\s+)?([\w\s]{1,40})/i);
  if (times) {
    const factor = /three|3x/i.test(times[2]) ? 3 : 2;
    const a = Object.keys(CRITERIA).find((k) => CRITERIA[k].test(times[1]));
    const b = Object.keys(CRITERIA).find((k) => CRITERIA[k].test(times[3]));
    if (a && b && a !== b) {
      const weights = { returns: 0, distributions: 0, uncalled: 0 };
      for (const k of Object.keys(CRITERIA)) if (CRITERIA[k].test(t)) weights[k] = 1;
      weights[b] = 1;
      weights[a] = factor;
      return weights;
    }
  }

  // A ranked order after "rank", "priority" or "most important": rank-sum weights (3, 2, 1).
  const rankAt = found(/\b(?:rank(?:ed|ing)?|priorit(?:y|ies|i[sz]e)|most\s+important|in\s+order\s+of\s+importance)\b/i, t);
  if (rankAt >= 0) {
    const tail = t.slice(rankAt);
    const order = Object.keys(CRITERIA)
      .map((k) => ({ k, at: found(CRITERIA[k], tail) }))
      .filter((x) => x.at >= 0)
      .sort((x, y) => x.at - y.at)
      .map((x) => x.k);
    if (order.length >= 2) {
      const weights = { returns: 0, distributions: 0, uncalled: 0 };
      order.forEach((k, i) => { weights[k] = order.length - i; });
      return weights;
    }
  }
  return null;
}

export function parseSaleInstructions(text, funds = []) {
  return {
    ...parseHolds(text, funds),
    maxAllocationPct: parseMaxAllocation(text),
    priceOnly: parsePriceOnly(text),
    customWeights: parseCustomWeights(text),
  };
}
