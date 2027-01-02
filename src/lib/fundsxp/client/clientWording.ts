/**
 * Last-step wording fixes for answers, applied when an answer is shown and when it is exported.
 * The system prompt asks for this wording, but the model does not follow word-level rules every
 * time (client review, Nov 2026), so the few that can be fixed safely are fixed here.
 */

const keepCase = (match: string, replacement: string) =>
  /^[A-Z]/.test(match) ? replacement.replace(/\b\w/g, (c) => c.toUpperCase()) : replacement;

export function applyClientWording(text: string): string {
  if (!text) return text;
  return text
    // "~$75.00M", "~36%": "~" is not used on Wall Street.
    .replace(/~\s*(?=[$\d])/g, '')
    // A bare "basket average" is ambiguous: always name the price.
    .replace(/\bbasket average\b(?!\s+price)/gi, (m) => keepCase(m, 'basket average price'))
    // "Yield" is a bond term; the client uses distribution language. Only noun phrases are
    // replaced ("forward yield"), never the verb ("would yield $150M").
    .replace(/\b(?:forward|current|distribution|cash|income|dividend|annual)\s+yields?\b/gi, (m) => keepCase(m, 'distributions'))
    .replace(/\bhighest[- ]yielding\b/gi, (m) => keepCase(m, 'highest-distributing'))
    // The client's term for the basket list is "Funds to Sell".
    .replace(/\bfunds sold:/gi, (m) => (/^F/.test(m) ? 'Funds to sell:' : 'funds to sell:'));
}
