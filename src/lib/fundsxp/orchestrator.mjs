// Ported from FundsXPAI server/index.mjs: the prompt-building orchestrator only.
// The HTTP server, static hosting, Supabase auth gate and rate limiter stay in FundsXPAI;
// Sabrina's /api/chat route handles sign-in, trials and limits. Logic below is unchanged.

import { FUNDSXP_SYSTEM_PROMPT, FUNDSXP_COT_PROMPT } from './prompt.mjs';
import { loadKnowledgeDocs, selectKnowledgeDocs } from './knowledgeRetrieval.mjs';
import {
  calculateMedianPrice,
  extractPricingInputs,
  formatPricingToolContext,
  shouldRunPricingCalculator,
  estimatePortfolioPricing,
  shouldRunPrivateCompanyCalculator,
  extractPrivateCompanyInputs,
  calculatePrivateCompanyPrice,
  formatPrivateCompanyToolContext,
  shouldRunWarrantCalculator,
  extractWarrantInputs,
  calculateWarrantPrice,
  formatWarrantToolContext,
  shouldRunFundCalculator,
  extractFundInputs,
  calculateFundSecondaryPrice,
  formatFundToolContext,
  shouldRunContinuationFundCalculator,
  extractContinuationFundInputs,
  calculateContinuationFundPrice,
  formatContinuationFundToolContext,
  shouldRunCFTermsEvaluator,
  extractCFTermsInputs,
  calculateCFTermsScore,
  evaluateCFvsClientObjectives,
  formatCFTermsToolContext,
  calculatePortfolioSummary,
  AMBIGUOUS_STRATEGY_INSTRUCTION,
  lookupStrategyRiskProfile,
} from './pricingCalculator.mjs';
import { parsePortfolioExcel, parsePortfolioDocx } from './portfolioParser.mjs';
import { optimizeSecondarySale } from './portfolioOptimizer.mjs';
import { stripReasoningFromSse, stripReasoningText } from './reasoningFilter.mjs';
import { sanitizePortfolio, MAX_PORTFOLIO_FUNDS } from './portfolioValidation.mjs';
import { describeFundRankings } from './rankingFacts.mjs';
import { parseSaleInstructions } from './saleInstructions.mjs';

export { loadKnowledgeDocs, selectKnowledgeDocs };

const fallbackKnowledgeDoc = {
  title: 'Sabrina™',
  filename: 'fundsxp_faq.docx',
  category: 'Sabrina™ Knowledge Base',
  content:
    'FundsXP is a subscription-based software platform for qualified investors to manage private capital liquidity through self-directed private auctions without an agent.\n' +
    'LPs can design private auctions to sell LP interests in venture capital, buyout, private credit, or real asset funds. FundsXP does not offer discretionary management, brokerage, or investment advisory services.\n' +
    'All structural decisions, pricing benchmarks, and legal exemptions must be certified by the user\'s legal and treasury advisors.\n' +
    'No specialized institutional knowledge document matched the query; advise user based on general platform principles.'
};

function formatSourceLabel(doc) {
  return doc?.category && doc.category !== 'none'
    ? `[Source: ${doc.title} - ${doc.category}]`
    : `[Source: ${doc?.title || 'FundsXP Knowledge Base'}]`;
}

function buildSourceLabelContext(docs) {
  return '\n\n=== AVAILABLE SOURCE LABELS ===\n' +
    docs.map((doc) => `${formatSourceLabel(doc)} (${doc.filename})`).join('\n');
}

function findPricingKnowledgeDoc() {
  return loadKnowledgeDocs().find((doc) => doc.id === 'fundsxp-median-price-calculator');
}

function includeDocOnce(docs, docToAdd) {
  if (!docToAdd || docs.some((doc) => doc.id === docToAdd.id)) {
    return docs;
  }
  return [docToAdd, ...docs];
}

// Strategy names the pricing engine accepts on their own but which have named sub-strategies.
const BROAD_PRICING_STRATEGIES = new Set(['buyout', 'venture', 'real estate', 'private credit', 'secondaries', 'natural resources']);

function buildPricingCalculatorContext(latestUserMessage) {
  if (!shouldRunPricingCalculator(latestUserMessage)) {
    return { context: '', pricingDoc: null };
  }

  // A broad strategy ("buyout fund", "venture fund") has sub-strategies that price differently.
  // Policy (confirmed with the client): ask for the sub-strategy before pricing, the same as the
  // fund and continuation-fund engines, instead of returning a generic estimate.
  const pricingInputs = extractPricingInputs(latestUserMessage);
  if (BROAD_PRICING_STRATEGIES.has(pricingInputs.strategy)) {
    return {
      context: '\n\n=== DETERMINISTIC PRICING CALCULATOR RESULT ===\n' + AMBIGUOUS_STRATEGY_INSTRUCTION,
      pricingDoc: null,
    };
  }

  try {
    const result = calculateMedianPrice(pricingInputs);
    return {
      context: formatPricingToolContext(result),
      pricingDoc: findPricingKnowledgeDoc(),
    };
  } catch (error) {
    return {
      context:
        '\n\n=== DETERMINISTIC PRICING CALCULATOR RESULT ===\n' +
        'The calculator could not run because required pricing inputs were missing or invalid. Ask the user for capital called percentage and any optional inputs they can provide.',
      pricingDoc: findPricingKnowledgeDoc(),
    };
  }
}

function findContinuationFundKnowledgeDoc() {
  return loadKnowledgeDocs().find((doc) => doc.id === 'continuation-fund-pricing-formula');
}

function buildContinuationFundContext(latestUserMessage) {
  if (!shouldRunContinuationFundCalculator(latestUserMessage)) {
    return { context: '', cvDoc: null };
  }

  try {
    const inputs = extractContinuationFundInputs(latestUserMessage);
    const result = calculateContinuationFundPrice(inputs);
    return {
      context: formatContinuationFundToolContext(result),
      // No formula document when there is no price: given the formula, the model computed
      // its own (wrong) estimate instead of asking for the sub-strategy.
      cvDoc: result ? findContinuationFundKnowledgeDoc() : null,
    };
  } catch (error) {
    return {
      context:
        '\n\n=== CONTINUATION FUND PRICING ENGINE RESULT ===\n' +
        'The continuation fund calculator could not run. Ask the user to clarify: ' +
        'the fund strategy and sub-strategy, capital called %, projected holding period (years), ' +
        'primary investment region, investment multiple (TVPI), and whether the fund is single asset.',
      cvDoc: findContinuationFundKnowledgeDoc(),
    };
  }
}

function buildCFTermsContext(latestUserMessage) {
  if (!shouldRunCFTermsEvaluator(latestUserMessage)) {
    return { context: '', cfTermsDoc: null };
  }

  try {
    const inputs = extractCFTermsInputs(latestUserMessage);
    const termsResult = calculateCFTermsScore(inputs.cf);
    const evalResult = evaluateCFvsClientObjectives(inputs.cf, inputs.lp);
    return {
      context: formatCFTermsToolContext(termsResult, evalResult) +
        // The knowledge base includes sample term sheets (e.g. a 10-asset vehicle with two
        // 1-year extensions and a follow-on reserve); the model presented them as this deal.
        '\nDEAL FACTS: Evaluate only the terms the user stated. Reference documents and sample term sheets are background, not this deal: never present their asset counts, performer mix, term length, extensions, follow-on reserves, vintage or strategy as facts about the user\'s continuation fund. List anything the evaluation needs but the user did not give as [Not provided by user]. Treat the user\'s figures with the labels they used (a "net MOIC" is net, not gross). This limits the facts, not the report: still include every mandatory section — the evaluation table, the fee-basis diligence note, AI Conviction Scores with adjusted projections, the implied annual return math wherever the user\'s inputs allow it (state which input is missing otherwise), and the final recommendation.\n',
      cfTermsDoc: findContinuationFundKnowledgeDoc(),
    };
  } catch (error) {
    return {
      context:
        '\n\n=== CONTINUATION FUND TERMS EVALUATION RESULT ===\n' +
        'The CF Terms Evaluator could not run. Ask the user for both their LP objectives and the CF\'s proposed terms (e.g. MOIC, IRR, mgmt fee, carry, preferred return).',
      cfTermsDoc: findContinuationFundKnowledgeDoc(),
    };
  }
}

function getEffectiveText(latestUserMessage, allMessages = []) {
  if (!Array.isArray(allMessages) || allMessages.length <= 1) {
    return latestUserMessage;
  }

  // If latestUserMessage starts a new standalone pricing or valuation request, return it directly so previous requests don't contaminate
  const isNewStandalone = /^(?:please\s+)?(?:estimate|price|calculate|what\s+is\s+the\s+(?:secondary\s+)?price|can\s+you\s+price)\b/i.test(latestUserMessage.trim()) ||
    (/\b(?:last\s+round|series\s+[a-z0-9]|stock\s+price|strike\s+price)\b/i.test(latestUserMessage) && /\$\s*\d+/i.test(latestUserMessage));
  if (isNewStandalone) {
    return latestUserMessage;
  }

  // Determine current domain of latestUserMessage
  const isLatestWarrant = /\b(warrant|warrants)\b/i.test(latestUserMessage);
  const isLatestPC = shouldRunPrivateCompanyCalculator(latestUserMessage) || /\b(liquidation preference|cap round|share class|preferred stock|common stock)\b/i.test(latestUserMessage);

  // If user explicitly switched to another major domain, don't mix old messages
  const isExplicitTopicSwitch = /\b(iran|war|pension|stress test|cfo|lpac)\b/i.test(latestUserMessage);
  if (isExplicitTopicSwitch) {
    return latestUserMessage;
  }

  // Filter recent messages matching the same domain to prevent cross-contamination
  const recentUserMsgs = allMessages
    .slice(-6)
    .filter(m => {
      if (!m || m.role !== 'user' || typeof m.content !== 'string') return false;
      const text = m.content.trim();
      if (isLatestPC && !isLatestWarrant) {
        if (/\b(warrant|warrants)\b/i.test(text) && !shouldRunPrivateCompanyCalculator(text)) return false;
      } else if (isLatestWarrant && !isLatestPC) {
        if (shouldRunPrivateCompanyCalculator(text) && !/\b(warrant|warrants)\b/i.test(text)) return false;
      }
      return true;
    })
    .map(m => m.content.trim());

  if (!recentUserMsgs.includes(latestUserMessage.trim())) {
    recentUserMsgs.push(latestUserMessage.trim());
  }

  // Reverse so newest messages appear FIRST when parsed by top-down regex
  return recentUserMsgs.slice().reverse().join('\n');
}

function buildPrivateCompanyContext(latestUserMessage, effectiveText = latestUserMessage) {
  // If the user's latest message is explicitly about warrants, don't run private company shares calculator
  const isExplicitWarrant = /\b(warrant|warrants|strike price|exercise price)\b/i.test(latestUserMessage);
  if (isExplicitWarrant) {
    return { context: '', pcDoc: null };
  }

  const isPCQuery = shouldRunPrivateCompanyCalculator(latestUserMessage) || shouldRunPrivateCompanyCalculator(effectiveText);
  if (!isPCQuery) {
    return { context: '', pcDoc: null };
  }

  try {
    // 1. Try extracting from latestUserMessage first
    const latestInputs = extractPrivateCompanyInputs(latestUserMessage);
    const hasPriceInLatest = latestInputs.basePrice !== undefined;
    const revInLatest = latestInputs.ltmRevenueGrowth !== undefined ? latestInputs.ltmRevenueGrowth : (latestInputs.l2yRevenueGrowth || 0);
    const meaningfulCountInLatest = [
      revInLatest !== 0 || /\brevenue\s*growth\b/i.test(latestUserMessage),
      latestInputs.ltmCashFlowPositive !== false || /\bpositive\b|\bnegative\b/i.test(latestUserMessage),
      latestInputs.largestShareholders !== undefined || /\binstitutional\b|\bretail\b/i.test(latestUserMessage),
      latestInputs.liquidationPreference !== 1.0 || /\bpreference\b|\bcommon\b|\bno preference\b/i.test(latestUserMessage),
      latestInputs.exitScenarioYes !== false || /\bexit\b/i.test(latestUserMessage),
    ].filter(Boolean).length;

    let inputs;
    if (hasPriceInLatest && meaningfulCountInLatest >= 1) {
      // Latest message contains its own price and at least one meaningful parameter.
      // Standalone query: DO NOT allow prior messages to leak into this valuation!
      inputs = latestInputs;
    } else {
      // Multi-turn continuation: merge missing inputs from effectiveText
      const fallbackInputs = extractPrivateCompanyInputs(effectiveText);
      inputs = {
        basePrice: hasPriceInLatest ? latestInputs.basePrice : fallbackInputs.basePrice,
        roundDateDescription: latestInputs.roundDateDescription || fallbackInputs.roundDateDescription,
        l2yRevenueGrowth: revInLatest !== 0 ? latestInputs.l2yRevenueGrowth : fallbackInputs.l2yRevenueGrowth,
        ltmRevenueGrowth: revInLatest !== 0 ? latestInputs.ltmRevenueGrowth : fallbackInputs.ltmRevenueGrowth,
        ltmCashFlowPositive: /\bcash\s*flow\b/i.test(latestUserMessage) ? latestInputs.ltmCashFlowPositive : fallbackInputs.ltmCashFlowPositive,
        next12mRevenueGrowth: latestInputs.next12mRevenueGrowth !== undefined ? latestInputs.next12mRevenueGrowth : fallbackInputs.next12mRevenueGrowth,
        largestShareholders: latestInputs.largestShareholders || fallbackInputs.largestShareholders,
        liquidationPreference: (/\b(?:common|preference|preferred|no preference)\b/i.test(latestUserMessage)) ? latestInputs.liquidationPreference : fallbackInputs.liquidationPreference,
        seniorLiquidationPreference: (/\bpreference\b/i.test(latestUserMessage)) ? latestInputs.seniorLiquidationPreference : fallbackInputs.seniorLiquidationPreference,
        seniorPreferredName: latestInputs.seniorPreferredName || fallbackInputs.seniorPreferredName,
        isParticipating: (/\b(?:participating|non-participating)\b/i.test(latestUserMessage)) ? latestInputs.isParticipating : fallbackInputs.isParticipating,
        isCapped: (/\bcapped\b/i.test(latestUserMessage)) ? latestInputs.isCapped : fallbackInputs.isCapped,
        exitScenarioYes: (/\bexit\b/i.test(latestUserMessage)) ? latestInputs.exitScenarioYes : fallbackInputs.exitScenarioYes,
      };
    }

    const rev = inputs.ltmRevenueGrowth !== undefined ? inputs.ltmRevenueGrowth : (inputs.l2yRevenueGrowth || 0);
    // Require at least basePrice + one other meaningful input to avoid defaulted guesses
    const meaningfulInputCount = [
      rev !== 0 || /\brevenue\s*growth\b/i.test(effectiveText),
      inputs.ltmCashFlowPositive !== false || /\bpositive\b|\bnegative\b/i.test(effectiveText),
      inputs.largestShareholders !== undefined || /\binstitutional\b|\bretail\b/i.test(effectiveText),
      inputs.liquidationPreference !== 1.0 || /\bpreference\b|\bcommon\b|\bno preference\b/i.test(effectiveText),
      inputs.exitScenarioYes !== false || /\bexit\b/i.test(effectiveText),
    ].filter(Boolean).length;

    if (!inputs.basePrice || meaningfulInputCount < 2) {
      return {
        context: '\n\n=== DETERMINISTIC PRIVATE COMPANY PRICING RESULT ===\n' +
          'CRITICAL INSTRUCTION: DO NOT GENERATE OR INFER A PRICE. INSUFFICIENT INPUTS.\n' +
          'The user has not provided enough information to generate a credible secondary price estimate. ' +
          'Ask the user for: LTM Revenue Growth %, LTM Cash Flow (positive/negative), ' +
          'Largest Shareholders (institutional/retail), and Liquidation Preference (e.g. 1x, 1.5x, or none for common stock).',
        pcDoc: null,
      };
    }

    const result = calculatePrivateCompanyPrice(inputs);
    return {
      context: formatPrivateCompanyToolContext(result),
      pcDoc: loadKnowledgeDocs().find((doc) => doc.id === 'private-company-pricing'),
    };
  } catch (error) {
    return {
      context: '\n\n=== DETERMINISTIC PRIVATE COMPANY PRICING RESULT ===\n' +
        'CRITICAL INSTRUCTION: DO NOT GENERATE OR INFER A PRICE. INSUFFICIENT INPUTS.\n' +
        'The calculator could not run. Ask the user for: Last cap round price, LTM Revenue Growth %, ' +
        'LTM Cash Flow (positive/negative), Largest Shareholders (institutional/retail), and Liquidation Preference.',
      pcDoc: null,
    };
  }
}

function buildWarrantContext(latestUserMessage, effectiveText = latestUserMessage) {
  // If the user's latest message is explicitly about private company shares or funds, don't run warrant calculator
  const isExplicitNonWarrant = /\b(shares\s+in\s+a\s+(?:private\s+)?|private\s+(?:\w+\s+){0,4}(?:company|firm|business|startup|corp)\s+shares|private\s+shares|(?:common|preferred|secondary)\s+shares|liquidation\s+preference|preferred\s+stock|common\s+stock|continuation\s+fund)\b/i.test(latestUserMessage);
  if (isExplicitNonWarrant) {
    return { context: '', warrantDoc: null };
  }

  const isWarrantQuery = shouldRunWarrantCalculator(latestUserMessage) || shouldRunWarrantCalculator(effectiveText);
  if (!isWarrantQuery) {
    return { context: '', warrantDoc: null };
  }

  try {
    // 1. Try extracting from latestUserMessage first
    const latestInputs = extractWarrantInputs(latestUserMessage);
    const hasCoreInLatest = latestInputs.stockPrice && latestInputs.exercisePrice && latestInputs.yearsToMaturity;

    let inputs;
    if (hasCoreInLatest) {
      // Standalone warrant query: DO NOT leak previous warrant queries!
      inputs = latestInputs;
    } else {
      // Multi-turn continuation: merge missing inputs from effectiveText
      const fallbackInputs = extractWarrantInputs(effectiveText);
      inputs = {
        stockPrice: latestInputs.stockPrice || fallbackInputs.stockPrice,
        roundDateDescription: latestInputs.roundDateDescription || fallbackInputs.roundDateDescription,
        exercisePrice: latestInputs.exercisePrice || fallbackInputs.exercisePrice,
        yearsToMaturity: latestInputs.yearsToMaturity || fallbackInputs.yearsToMaturity,
        riskFreeRate: latestInputs.riskFreeRate !== undefined ? latestInputs.riskFreeRate : fallbackInputs.riskFreeRate,
        volatility: latestInputs.volatility !== undefined ? latestInputs.volatility : fallbackInputs.volatility,
        ltmRevenueGrowth: latestInputs.ltmRevenueGrowth !== undefined ? latestInputs.ltmRevenueGrowth : fallbackInputs.ltmRevenueGrowth,
        next12mRevenueGrowth: latestInputs.next12mRevenueGrowth !== undefined ? latestInputs.next12mRevenueGrowth : fallbackInputs.next12mRevenueGrowth,
        isRestricted: latestInputs.isRestricted !== undefined ? latestInputs.isRestricted : fallbackInputs.isRestricted,
        isExitUncertain: latestInputs.isExitUncertain !== undefined ? latestInputs.isExitUncertain : fallbackInputs.isExitUncertain,
      };
    }

    // Only core warrant inputs are mandatory: stockPrice, exercisePrice, and yearsToMaturity
    // Defaults for private company market convention apply if not provided (80% volatility, 4.5% US Treasury yield, restricted)
    if (!inputs.stockPrice || !inputs.exercisePrice || !inputs.yearsToMaturity) {
      const missing = [];
      if (!inputs.stockPrice) missing.push('current stock / share price');
      if (!inputs.exercisePrice) missing.push('exercise (strike) price');
      if (!inputs.yearsToMaturity) missing.push('years to maturity');
      return {
        context: `\n\n=== DETERMINISTIC WARRANT PRICING RESULT ===\n` +
          `CRITICAL INSTRUCTION: DO NOT GENERATE OR INFER A PRICE. INSUFFICIENT INPUTS.\n` +
          `Missing required core inputs: ${missing.join(', ')}. Ask the user to provide these specific inputs before estimating the warrant price.`,
        warrantDoc: null,
      };
    }

    const result = calculateWarrantPrice(inputs);
    return {
      context: formatWarrantToolContext(result),
      warrantDoc: loadKnowledgeDocs().find((doc) => doc.id === 'warrant-pricing'),
    };
  } catch (error) {
    return {
      context: '\n\n=== DETERMINISTIC WARRANT PRICING RESULT ===\n' +
        'CRITICAL INSTRUCTION: DO NOT GENERATE OR INFER A PRICE. INSUFFICIENT INPUTS.\n' +
        'The warrant calculator could not run. Ask the user to provide: ' +
        'current stock price, exercise (strike) price, and years to maturity.',
      warrantDoc: null,
    };
  }
}

function buildFundContext(latestUserMessage) {
  if (!shouldRunFundCalculator(latestUserMessage)) {
    return { context: '' };
  }

  try {
    const inputs = extractFundInputs(latestUserMessage);
    const result = calculateFundSecondaryPrice(inputs);
    // result is null when strategy is ambiguous — formatFundToolContext handles this gracefully
    return { context: formatFundToolContext(result) };
  } catch (error) {
    return {
      context: '\n\n=== DETERMINISTIC FUND SECONDARY PRICE RESULT ===\n' +
        'CRITICAL INSTRUCTION: DO NOT GENERATE OR INFER A PRICE. AMBIGUOUS STRATEGY.\n' +
        'The fund calculator could not run. Ask the user to clarify: ' +
        'the fund strategy and sub-strategy, capital called %, fund age or vintage year, ' +
        'primary investment region, investment multiple (TVPI), and whether the fund is a feeder/FOF or offshore.',
    };
  }
}

const UNIT_MULTIPLIERS = { m: 1e6, mm: 1e6, million: 1e6, b: 1e9, bn: 1e9, billion: 1e9 };
const AMOUNT = String.raw`\$?\s*([\d,]+(?:\.\d+)?)\s*(mm|million|m|bn|billion|b)\b`;

/**
 * Finds the cash the user wants to raise, in dollars, or null.
 * Amounts tied to an intent ("raise $50M", "$50M of cash") win over the first dollar figure
 * in the message, so "my $500M portfolio, raise $50M" targets $50M, not $500M.
 */
export function extractTargetCash(text = '') {
  const toDollars = (match) => {
    const value = parseFloat(match[1].replace(/,/g, ''));
    const multiplier = UNIT_MULTIPLIERS[match[2].toLowerCase()];
    return Number.isFinite(value) && value > 0 && multiplier ? value * multiplier : null;
  };

  const patterns = [
    // "raise $50M", "generate ~$50 million", "need about $1.2bn", "target of $50M"
    new RegExp(String.raw`\b(?:raise|raising|generate|generating|need|needs|needing|target(?:ing)?|liquidity\s+of|proceeds\s+of|cash\s+need\s+of)\s+(?:of\s+|about\s+|approximately\s+|around\s+|roughly\s+|~\s*)?` + AMOUNT, 'i'),
    // "$50M in cash", "$50 million of liquidity"
    new RegExp(AMOUNT + String.raw`\s+(?:in\s+|of\s+)?(?:cash|liquidity|proceeds)\b`, 'i'),
    // Fallback: first dollar amount with a unit
    new RegExp(String.raw`\$\s*([\d,]+(?:\.\d+)?)\s*(mm|million|m|bn|billion|b)\b`, 'i'),
  ];

  for (const pattern of patterns) {
    const match = text.match(pattern);
    if (match) {
      const dollars = toDollars(match);
      if (dollars !== null) return dollars;
    }
  }
  return null;
}

// ─── Attached files and the portfolio carried with them ─────────────────────────────────────
// The client sends an uploaded file as one user message:
//   === ATTACHED FILE CONTENT (<name>) ===\n<file text>\n\n
//   [=== PORTFOLIO DATA (JSON) ===\n<parsed portfolio JSON>\n\n]
//   === USER MESSAGE ===\n<what the person typed>
// The portfolio JSON travels inside the saved message so later turns in the same chat (and the
// chat after a refresh) can still give the engines the portfolio, not just the file's text.
const ATTACHED_FILE_PREFIX_RE = /^=== ATTACHED FILE CONTENT \((.*?)\) ===\n/;
const PORTFOLIO_DATA_MARKER = '=== PORTFOLIO DATA (JSON) ===';
const USER_MESSAGE_MARKER = '=== USER MESSAGE ===';

export function parseAttachedMessage(content) {
  if (typeof content !== 'string') return null;
  const prefix = content.match(ATTACHED_FILE_PREFIX_RE);
  if (!prefix) return null;
  const userIdx = content.lastIndexOf(USER_MESSAGE_MARKER);
  const body = content.slice(prefix[0].length, userIdx === -1 ? content.length : userIdx);
  const userText = userIdx === -1 ? '' : content.slice(userIdx + USER_MESSAGE_MARKER.length).replace(/^\n/, '');
  const dataIdx = body.indexOf(PORTFOLIO_DATA_MARKER);
  return {
    fileName: prefix[1],
    fileText: (dataIdx === -1 ? body : body.slice(0, dataIdx)).trim(),
    portfolioJson: dataIdx === -1 ? null : body.slice(dataIdx + PORTFOLIO_DATA_MARKER.length).trim(),
    userText,
  };
}

function formatAttachedMessage({ fileName, fileText, userText }) {
  return `=== ATTACHED FILE CONTENT (${fileName}) ===\n${fileText}\n\n${USER_MESSAGE_MARKER}\n${userText}`;
}

/** The message without its portfolio JSON: that is engine input, never text for the model. */
export function removePortfolioData(content) {
  const parsed = parseAttachedMessage(content);
  return parsed && parsed.portfolioJson !== null ? formatAttachedMessage(parsed) : content;
}

/** What the person typed, without any attached file. */
export function getUserText(content) {
  const parsed = parseAttachedMessage(content);
  return parsed ? parsed.userText : (content || '');
}

/** The most recently attached portfolio in the chat, or null. */
export function findPortfolioInHistory(messages = []) {
  if (!Array.isArray(messages)) return null;
  for (let i = messages.length - 1; i >= 0; i--) {
    const message = messages[i];
    if (message?.role !== 'user') continue;
    const json = parseAttachedMessage(message.content)?.portfolioJson;
    if (!json) continue;
    try {
      return JSON.parse(json);
    } catch {
      continue;
    }
  }
  return null;
}

// A percentage as the user wrote it: 80 → "80", 94.5 → "94.5" (toFixed(0) turned 94.5 into 95).
function formatPct(value) {
  return Number.isInteger(value) ? String(value) : String(Number(value.toFixed(2)));
}

// Questions about the attached portfolio as a whole. Anything else (a single fund, a company,
// a warrant, a continuation fund) is a standalone question and gets no portfolio context, so
// the portfolio does not leak into unrelated answers.
const PORTFOLIO_QUERY_RE =
  /\b(portfolio|each fund|every fund|all (?:the |my |of my )?funds|which funds|funds? to (?:sell|hold|keep)|combination|basket|optimi[sz]|rebalanc|raise|generate|liquidity|proceeds|summar)/i;

// A request to sell part of a portfolio ("raise $150 million at a minimum average price of 90%").
// Narrower than PORTFOLIO_QUERY_RE so single-fund pricing questions are not caught.
const PORTFOLIO_SALE_RE =
  /\b(?:raise|generate)\s+(?:~|about\s+|approximately\s+)?\$\s*[\d,.]+\s*(?:mm|m|million|bn|b|billion)\b|\bminimum\s+(?:weighted[-\s])?average\s+price\b|\bwhich\s+funds\b|\bfunds?\s+to\s+sell\b|\bsale\s+basket\b/i;

const NO_PORTFOLIO_INSTRUCTION =
  '\n\n=== NO PORTFOLIO ATTACHED ===\n' +
  'The user is asking for a multi-fund portfolio sale, but no portfolio file is attached to this chat. ' +
  'Start with a short bulleted list restating every constraint in the latest message as you understood it (cash target, minimum price, holds, weights, allocation limit, distribution floor). ' +
  'A minimum price is a weighted-average across all funds sold together: state that, and do not ask whether it applies to each fund. ' +
  'Then ask the user to upload the portfolio ' +
  '(Word, Excel, PDF or CSV) listing each fund with its name, strategy and sub-strategy, vintage, commitment, NAV, % called, Annual Distribution Rate and Annual Total Return. ' +
  'DO NOT invent, estimate or illustrate any fund, price, NAV, basket or calculation, and do not price any single fund. ' +
  'Do not ask for sub-strategies separately and do not list the pricing formulas. Use "weighted-average" (never "blended") and never use the words "recommend", "exact" or "hard constraint".\n';

// "minimum price of 80%", "minimum average price of 100%", "minimum weighted-average
// secondary price of 92.5%", "price floor of 85%", "at least 90%". ("minimum average price"
// used to fall through to the default 15% discount and was read as 85%.)
const PRICE_FLOOR_RE = /(?:minimum\s+(?:(?:weighted[\s-]*)?average\s+|blended\s+)?(?:secondary\s+)?(?:median\s+)?price\s+(?:of\s+|at\s+)?|(?:average\s+)?price\s+floor\s+(?:of\s+)?|at\s+least\s+)(\d+(?:\.\d+)?)\s*%\s*(?:of\s+nav)?/i;
const DISCOUNT_RE = /(?:discount|hit|loss|haircut|max\s+discount)s?\s*(?:of|deeper than|worse than|greater than|up to)?\s*(\d+(?:\.\d+)?)%|(\d+(?:\.\d+)?)%\s*(?:discount|hit|loss|haircut)/i;

/**
 * Sabrina fix: the most recent minimum price or discount the user gave before their latest
 * message in this chat, or null. The latest user message itself is skipped.
 */
export function findEarlierPriceConstraint(messages = []) {
  if (!Array.isArray(messages)) return null;
  const users = messages.filter((m) => m?.role === 'user' && typeof m.content === 'string');
  for (let i = users.length - 2; i >= 0; i--) {
    const text = getUserText(removePortfolioData(users[i].content));
    const priceFloorMatch = text.match(PRICE_FLOOR_RE);
    const discountMatch = text.match(DISCOUNT_RE);
    if (priceFloorMatch || discountMatch) return { priceFloorMatch, discountMatch, text };
  }
  return null;
}

function hasMedianPrice(context) {
  return /secondary median price estimate:/i.test(context);
}

export async function buildSystemMessage(rawLatestUserMessage, ragConfig = {}, contextFiles = [], allMessages = []) {
  const latestUserMessage = removePortfolioData(rawLatestUserMessage);
  const recoveredPortfolio = contextFiles.some((f) => f && f.portfolio) ? null : findPortfolioInHistory(allMessages);
  const portfolioFiles = recoveredPortfolio ? [...contextFiles, { portfolio: recoveredPortfolio }] : contextFiles;
  const userText = getUserText(latestUserMessage);
  const isPortfolioQuery = portfolioFiles.some((f) => f && f.portfolio) &&
    (Boolean(parseAttachedMessage(latestUserMessage)) || PORTFOLIO_QUERY_RE.test(userText));

  // Portfolio questions are answered by the portfolio engine alone. The single-security
  // calculators would otherwise pick a strategy out of the file text and add a stray price.
  // A portfolio sale request with no portfolio attached must not reach them either: "raise $150M …
  // uncalled 10%" was read as a $150M buyout fund 10% called and priced at 87.41%.
  const isSaleWithoutPortfolio = !portfolioFiles.some((f) => f && f.portfolio) && PORTFOLIO_SALE_RE.test(userText);
  const calcText = isPortfolioQuery || isSaleWithoutPortfolio ? '' : latestUserMessage;
  const effectiveText = isPortfolioQuery || isSaleWithoutPortfolio ? '' : getEffectiveText(latestUserMessage, allMessages);
  const selectedDocs = await selectKnowledgeDocs(latestUserMessage, ragConfig);
  let pricingContext = buildPricingCalculatorContext(calcText);
  const cvContext = buildContinuationFundContext(calcText);
  const cfTermsContext = buildCFTermsContext(calcText);
  // The company and warrant calculators also read earlier turns (effectiveText), so a
  // continuation-fund question asked after a common-stock question was getting the stock price
  // too. Continuation-fund questions never need them.
  const isContinuationFundQuestion = Boolean(cvContext.context || cfTermsContext.context);
  const pcContext = isContinuationFundQuestion ? { context: '', pcDoc: null } : buildPrivateCompanyContext(calcText, effectiveText);
  const warrantContext = isContinuationFundQuestion ? { context: '', warrantDoc: null } : buildWarrantContext(calcText, effectiveText);
  let fundContext = buildFundContext(calcText);

  // One price per question. Several engines can match the same wording, and each block tells
  // the model its number is the only authorised one, so the model picked between them at
  // random (97.41% vs 97.73% for the same continuation fund). The most specific engine wins.
  const noPricing = { context: '', pricingDoc: null };
  if (cvContext.context || pcContext.context || warrantContext.context) {
    pricingContext = noPricing;
    fundContext = { context: '' };
  } else if (pricingContext.context && fundContext.context) {
    if (hasMedianPrice(pricingContext.context) || !hasMedianPrice(fundContext.context)) {
      fundContext = { context: '' };
    } else {
      pricingContext = noPricing;
    }
  }

  let contextDocs = includeDocOnce(
    selectedDocs.length ? selectedDocs : [{ title: 'Fallback', filename: 'none', category: 'none', content: '' }],
    pricingContext.pricingDoc
  );
  contextDocs = includeDocOnce(contextDocs, cvContext.cvDoc);
  contextDocs = includeDocOnce(contextDocs, cfTermsContext.cfTermsDoc);
  contextDocs = includeDocOnce(contextDocs, pcContext.pcDoc);
  contextDocs = includeDocOnce(contextDocs, warrantContext.warrantDoc);
  // When the engine could not price the fund, keep the pricing formulas out of the prompt
  // (keyword retrieval can still select them) so the model has nothing to improvise from.
  if (/AMBIGUOUS_STRATEGY/.test(pricingContext.context + cvContext.context + fundContext.context)) {
    const formulaDocIds = new Set(['continuation-fund-pricing-formula', 'fundsxp-median-price-calculator']);
    contextDocs = contextDocs.filter((doc) => !formulaDocIds.has(doc.id));
  }

  let knowledgeContext;

  const currentCalendarDate = new Date().toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
  const dateReportingContext = `\n\n=== CURRENT SYSTEM REPORTING DATE ===\n` +
    `Today's exact calendar date: ${currentCalendarDate}\n` +
    `When providing secondary reports, you MUST list "${currentCalendarDate}" as the "Secondary report as of date". NEVER output informal relative terms such as "Today".\n`;

  const calculatorContext = dateReportingContext + pricingContext.context + cvContext.context + cfTermsContext.context + pcContext.context + warrantContext.context + fundContext.context;

  if (ragConfig.xmlContext) {
    knowledgeContext = calculatorContext + '\n\n<documents>\n'+
      contextDocs
        .map((doc) => `<document>\n<title>${doc.title} (${doc.filename})</title>\n<category>${doc.category}</category>\n<source_label>${formatSourceLabel(doc)}</source_label>\n<content>\n${doc.content}\n</content>\n</document>`)
        .join('\n\n') +
      '\n</documents>';
  } else {
    knowledgeContext = calculatorContext + '\n\n=== INGESTED INSTITUTIONAL KNOWLEDGEBASE & MANUALS ===\n' +
      'Use the following private capital and institutional liquidity manuals to guide strategic advice, stress-test scenarios, rebalancing rules, and institutional personas.\n\n' +
      contextDocs
        .map((doc) => `--- DOCUMENT: ${doc.title} (${doc.filename})\nCategory: ${doc.category}\nSource Label: ${formatSourceLabel(doc)}\nContent:\n${doc.content}`)
        .join('\n\n');
  }

  // Handle Portfolio Data
  let portfolioContext = '';
  const portfolios = (isPortfolioQuery ? portfolioFiles : []).filter(f => f && f.portfolio).map(f => f.portfolio);
  const validatedPortfolio = portfolios.length > 0 ? sanitizePortfolio(portfolios[0]) : null;
  if (validatedPortfolio) {
    const portfolio = validatedPortfolio.funds;
    const summary = calculatePortfolioSummary(portfolio);
    let soldIdsForRanking = new Set();

    portfolioContext += `\n\n=== PORTFOLIO VALUATION ENGINE (GROUND TRUTH ARITHMETIC) ===\n`;
    portfolioContext += `The attached portfolio contains ${portfolio.length} funds.\n`;
    if (validatedPortfolio.rejectedCount > 0) {
      portfolioContext += `NOTE: ${validatedPortfolio.rejectedCount} row(s) of the attached portfolio were excluded because they had no valid positive NAV or exceeded the ${MAX_PORTFOLIO_FUNDS}-fund limit. Tell the user which totals exclude them.\n`;
    }
    portfolioContext += `Total Portfolio NAV: $${(summary.totalNav / 1e6).toFixed(2)}M\n`;
    portfolioContext += `Total Portfolio Commitment: $${(summary.totalCommitment / 1e6).toFixed(2)}M\n`;
    portfolioContext += `Total Capital Called: $${(summary.totalCalled / 1e6).toFixed(2)}M\n`;
    portfolioContext += `Total Estimated Secondary Proceeds: $${(summary.totalProceeds / 1e6).toFixed(2)}M\n`;
    portfolioContext += `Combined Weighted-Average Secondary Median Price: ${summary.blendedSecondaryPricePercent.toFixed(2)}% of NAV\n`;
    portfolioContext += `Total Quarterly Distributions: $${(summary.totalQuarterlyDistributions / 1e6).toFixed(2)}M/quarter\n\n`;
    portfolioContext += `Individual Fund Valuations:\n`;
    portfolio.forEach(f => {
      const pricePct = f.secondaryPricePercent !== undefined ? f.secondaryPricePercent : (100 - (f.expectedDiscount || 0));
      const proceedsM = f.estimatedProceeds ? (f.estimatedProceeds / 1e6) : ((f.nav * (pricePct / 100)) / 1e6);
      const risk = lookupStrategyRiskProfile(f.strategy);
      const riskText = risk
        ? `Risk Profile = ${risk.risk} | Target Return = ${risk.target} | Primary Driver = ${risk.driver}`
        : 'Risk Profile / Target Return / Primary Driver = not in the ingested risk-profile table for this strategy';
      portfolioContext += `- ${f.name || f.id}: Secondary Median Price Estimate = ${pricePct.toFixed(2)}% of NAV | NAV = $${(f.nav / 1e6).toFixed(2)}M | Proceeds = $${proceedsM.toFixed(2)}M | Strategy = ${f.strategy || 'Buyout'} | Vintage = ${f.vintage} | Called = ${f.calledPct || 100}% | Annual Dist Rate = ${f.annualDistRate || 0}% | Quarterly Dist = $${((f.estimatedQuarterlyDistributions || 0) / 1e6).toFixed(2)}M | Annual Return = ${f.annualTotalReturn || 0}% | ${riskText}\n`;
    });
    portfolioContext += `When reporting Risk Profile, Target Return and Primary Driver for these funds, use the values above for each fund. Where a fund's strategy is marked as not in the table, say so for that fund only.\n`;
    portfolioContext += `\nCRITICAL PRICING INSTRUCTION:\n`;
    portfolioContext += `When estimating secondary prices for this portfolio, you MUST report each fund's secondary median price estimate and the combined portfolio weighted-average secondary median price as ${summary.blendedSecondaryPricePercent.toFixed(2)}% of NAV. DO NOT recalculate or substitute a different weighted average. The arithmetic must match the exact weighted average across all funds.\n`;
    
    // Attempt to extract optimization constraints
    const targetCash = extractTargetCash(userText);
    // Price-floor and discount patterns: see PRICE_FLOOR_RE and DISCOUNT_RE.
    let priceFloorMatch = userText.match(PRICE_FLOOR_RE);
    let discountMatch = userText.match(DISCOUNT_RE);
    // Sabrina fix: a follow-up sale request ("now raise $80 million instead") that states no
    // minimum price skipped the optimizer, and the model invented its own basket ($113M for an
    // $80M target). Reuse the most recent minimum price or discount given earlier in this chat.
    let carriedPriceFrom = null;
    if (!priceFloorMatch && !discountMatch && targetCash !== null && PORTFOLIO_SALE_RE.test(userText)) {
      const earlier = findEarlierPriceConstraint(allMessages);
      if (earlier) {
        priceFloorMatch = earlier.priceFloorMatch;
        discountMatch = earlier.discountMatch;
        carriedPriceFrom = earlier.text;
      }
    }
    // Decimals allowed: "$38.2 million per quarter" used to be read as $2M.
    const distMatch = userText.match(/(?:\$?(\d[\d,]*(?:\.\d+)?)\s*(?:m|mm|million)\b).{0,40}(?:per quarter|quarterly|dist)/i);
    
    const retainHighestReturn = /highest\s+(?:annual\s+)?(?:total\s+)?return|retain\s+(?:my\s+)?highest/i.test(userText);
    const sellLowestReturn = /lowest\s+(?:annual\s+)?(?:total\s+)?return|sell\s+(?:funds\s+with\s+)?(?:the\s+)?lowest\s+(?:annual\s+)?(?:total\s+)?return/i.test(userText);
    const holdHighestDistRate = /highest\s+(?:annual\s+)?distribution|hold\s+(?:funds\s+with\s+)?(?:the\s+)?highest\s+(?:annual\s+)?distribution|cash\s+flow\s+going\s+forward/i.test(userText);
    const sellHighestUncalled = /highest\s+uncalled|highest\s+unfunded|sell\s+(?:funds\s+with\s+)?(?:the\s+)?highest\s+(?:uncalled|unfunded)/i.test(userText);
    const sellLowestCalled = /lowest\s+called|sell\s+(?:funds\s+with\s+)?(?:the\s+)?lowest\s+called/i.test(userText);
    const isOptimizationQuery = targetCash !== null && (Boolean(discountMatch) || Boolean(priceFloorMatch) || /optimi|rebalanc|what combination/i.test(userText));

    if (isOptimizationQuery) {
      const maxDiscount = discountMatch
        ? parseFloat(discountMatch[1] || discountMatch[2])
        : (priceFloorMatch ? (100 - parseFloat(priceFloorMatch[1])) : 15);
      
      const minDist = distMatch ? parseFloat(distMatch[1].replace(/,/g, '')) * 1000000 : 0;
      const minPriceFloorPct = priceFloorMatch ? parseFloat(priceFloorMatch[1]) : (100 - maxDiscount);

      // NOTE: The LP/GP deal-type decision tree (dealTypeEngine.mjs) is intentionally not
      // invoked here. Its inputs (NAV facility permitted, partner availability, etc.) cannot be
      // derived from the user's message, and feeding it hardcoded defaults produced a fixed,
      // misleading recommendation that was never surfaced to the model anyway.

      // Holds, custom/ranked weights, "no other constraints" and per-fund allocation limits.
      const instructions = parseSaleInstructions(userText, portfolio);
      const optResult = optimizeSecondarySale(portfolio, targetCash, maxDiscount, minDist, {
        retainHighestReturn,
        sellLowestReturn,
        holdHighestDistRate,
        sellHighestUncalled,
        sellLowestCalled,
        minPriceFloorPct,
        holdIds: instructions.holdIds,
        softHoldIds: instructions.softHoldIds,
        customWeights: instructions.customWeights,
        priceOnly: instructions.priceOnly,
        maxAllocationPct: instructions.maxAllocationPct,
      });
      
      portfolioContext += `\n=== BACKEND OPTIMIZER RESULT (ARITHMETIC VALIDATED) ===\n`;
      portfolioContext += `Target Secondary Proceeds: $${(targetCash / 1e6).toFixed(2)}M\n`;
      portfolioContext += `Minimum Secondary Price: ${minPriceFloorPct.toFixed(2)}% of NAV — the MINIMUM AVERAGE PRICE across all funds sold together. Lower-priced funds may be included in a multi-fund basket as long as the weighted-average price of the whole package meets or exceeds it.\n`;
      if (carriedPriceFrom) {
        portfolioContext += `MINIMUM PRICE CARRIED OVER: The latest message did not state a minimum price, so the ${formatPct(minPriceFloorPct)}% minimum average price from the user's earlier message in this chat was applied. Say so in one sentence in the Executive Summary, and ask whether they want a different minimum price.\n`;
      }
      if (distMatch) {
        portfolioContext += `Minimum Quarterly Distributions Preserved: $${(minDist / 1e6).toFixed(2)}M/quarter\n`;
      }

      if (optResult.validPartialTrims && optResult.validPartialTrims.length > 0) {
        portfolioContext += `\nSINGLE-FUND PARTIAL TRIMS (reference only — each fund priced at or above the minimum on its own; show as a table only if the user asks for every fund to meet the minimum individually):\n`;
        optResult.validPartialTrims.forEach(trim => {
          portfolioContext += `- ${trim.fundName}: Sell $${(trim.navToSell / 1e6).toFixed(2)}M NAV (${(100 - trim.retainedPercent).toFixed(1)}% of fund) at ${trim.pricePercent.toFixed(2)}% of NAV to raise $${(trim.proceeds / 1e6).toFixed(2)}M secondary proceeds. Remaining Fund NAV: $${(trim.remainingFundNav / 1e6).toFixed(2)}M (${trim.retainedPercent.toFixed(1)}% retained). Total Portfolio Remaining NAV: $${(trim.remainingPortfolioNav / 1e6).toFixed(2)}M. Annual Distribution Rate: ${trim.annualDistRate}%. Quarterly Distributions Preserved: $${(trim.remainingDistributions / 1e6).toFixed(2)}M. Annual Total Return: ${trim.annualTotalReturn}%. Uncalled Commitments Eliminated: $${((trim.uncalledEliminated || 0) / 1e6).toFixed(1)}M.\n`;
        });
      }

      if (optResult.rankedByLowestReturn && optResult.rankedByLowestReturn.length > 0) {
        portfolioContext += `\nAnnual Total Return Ranking (Lowest to Highest — candidates to sell per Constraint 3):\n`;
        optResult.rankedByLowestReturn.forEach(f => {
          portfolioContext += `- ${f.name}: ${f.annualTotalReturn || 0}%\n`;
        });
      }

      if (optResult.rankedByDistRate && optResult.rankedByDistRate.length > 0) {
        portfolioContext += `\nAnnual Distribution Rate % Ranking (Highest to Lowest — funds to hold for forward cash flow per Constraint 2):\n`;
        optResult.rankedByDistRate.forEach(f => {
          portfolioContext += `- ${f.name}: ${f.annualDistRate || 0}%\n`;
        });
      }

      if (optResult.rankedByUncalled && optResult.rankedByUncalled.length > 0) {
        portfolioContext += `\nUncalled Commitments Ranking (Highest to Lowest — candidates to sell to eliminate liabilities per Constraint 4):\n`;
        optResult.rankedByUncalled.forEach(f => {
          portfolioContext += `- ${f.name}: $${((f.unfunded || 0) / 1e6).toFixed(1)}M (${100 - (f.calledPct || 0)}% uncalled)\n`;
        });
      }

      // Multi-fund optimized solution (from the multi-fund solver)
      if (optResult.feasible && optResult.soldFunds && optResult.soldFunds.length > 0) {
        const criteriaLabels = {
          returns: 'sell lowest Annual Total Return',
          distributions: 'preserve Annual Distribution Rate',
          uncalled: 'eliminate highest uncalled commitments',
          called: 'sell lowest called %',
        };
        const w = optResult.appliedWeights || {};
        const weighted = (optResult.appliedCriteria || []).filter((c) => c !== 'price' && (w[c] || 0) > 0);
        const equalWeights = weighted.length > 0 && weighted.every((c) => Math.abs((w[c] || 0) - (w[weighted[0]] || 0)) < 1e-9);
        const objectiveText = optResult.objective === 'price'
          ? 'objective: the highest weighted-average price — the user stated no other preferences, so none were applied'
          : `${equalWeights ? 'equal weight across' : 'custom weights'}: ${weighted.map((c) => `${criteriaLabels[c] || c}${equalWeights ? '' : ` ${Math.round((w[c] || 0) * 100)}%`}`).join('; ')}${optResult.usedDefaultCriteria && equalWeights ? ' — default criteria, user stated no explicit preference' : ''}`;
        const compromise = optResult.compromise;
        portfolioContext += `\nOPTIMIZED MULTI-FUND SALE BASKET (${objectiveText}${compromise ? `; COMPROMISE — the requested ${formatPct(minPriceFloorPct)}% minimum average price cannot be reached` : '; the minimum average price across the funds sold is met'}):\n`;
        const relaxedDist = (optResult.relaxedConstraints || []).find((r) => r.constraint === 'minDistributions');
        if (relaxedDist) {
          portfolioContext += `BEST COMPROMISE ON DISTRIBUTIONS: the requested $${(relaxedDist.requested / 1e6).toFixed(2)}M of quarterly distributions cannot be kept while raising $${(targetCash / 1e6).toFixed(2)}M. The most that can be kept is $${(relaxedDist.applied / 1e6).toFixed(2)}M per quarter, and the basket uses that. Open the Executive Summary with: "Since your objectives and constraints are in conflict, our optimization model seeks the best compromise solution." Then state the requested and applied figures.\n`;
        }
        if ((optResult.heldFunds || []).length) {
          portfolioContext += `HELD (never sold, as instructed): ${optResult.heldFunds.map((f) => `${f.name} (${f.strategy})`).join(', ')}. They are excluded from the optimization, including the highest achievable price below. State this.\n`;
        }
        if ((optResult.softHeldFunds || []).length) {
          portfolioContext += `PREFERRED TO KEEP (sold only if nothing else works): ${optResult.softHeldFunds.map((f) => `${f.name} (${f.strategy})`).join(', ')}.\n`;
        }
        portfolioContext += `Weighted-Average Secondary Median Price of the Funds Sold: ${optResult.blendedPricePercent.toFixed(2)}% of NAV (${compromise ? `below the requested ${formatPct(minPriceFloorPct)}% minimum — see COMPROMISE below` : `meets the ${formatPct(minPriceFloorPct)}% minimum average price`})\n`;
        portfolioContext += `Total NAV to Sell: $${(optResult.totalNavSold / 1e6).toFixed(2)}M → Target Secondary Proceeds: $${(optResult.cashRaised / 1e6).toFixed(2)}M\n`;
        const shadow = Number(optResult.shadowPrice) || 0;
        // Client: the technique is internal ("Lagrange" is for our use only). Describe what the
        // optimizer does in plain highlights, not the formula.
        portfolioContext += `METHOD (describe in two or three plain sentences; never name the technique — do not write "Lagrange", "multiplier", "linear program", "λ" or "shadow-price jump" in the text): The optimizer considers every possible mix of the funds and picks the one that best serves ${optResult.objective === 'price' ? 'the only stated objective, the highest weighted-average price' : equalWeights ? 'the stated objectives, weighted equally' : "the user's weighted objectives"}, while raising the cash target and respecting the minimum average price, fund sizes and a limit of ${optResult.maxSharePerFund === 1 ? 'half the cash from one fund (lifted here, because the minimum price could not be met otherwise)' : 'no more than half of the cash from any one fund'}.${optResult.objective === 'price' ? '' : shadow > 0 ? ' Meeting the minimum price costs some of the other objectives, so the basket leans toward higher-priced funds more than the objectives alone would.' : ' The minimum price did not change the basket: the best basket for the objectives already clears it.'}${Number(optResult.distributionMultiplier) > 0 ? ' Keeping the required quarterly distributions shifted the sale toward funds that give up less distribution per dollar raised — say so.' : ''}\n`;
        if (compromise && optResult.objective === 'price') {
          portfolioContext += `HIGHEST ACHIEVABLE PRICE: No basket can raise $${(targetCash / 1e6).toFixed(2)}M at the requested ${formatPct(minPriceFloorPct)}% minimum average price. Because price is the only objective, the optimization result is the highest weighted-average price achievable for this cash target: ${compromise.maxAchievablePricePercent.toFixed(2)}% of NAV. Do not describe a compromise, a trade-off frontier, a shadow-price jump or an objective score retained.\n`;
        } else if (compromise) {
          portfolioContext += `COMPROMISE: No basket can raise $${(targetCash / 1e6).toFixed(2)}M at the requested ${formatPct(minPriceFloorPct)}% minimum average price. The highest weighted-average price achievable for this cash target is ${compromise.maxAchievablePricePercent.toFixed(2)}% of NAV (${compromise.maxAchievableFunds.map((f) => `${f.name} $${(f.cashRaised / 1e6).toFixed(2)}M`).join(', ')}), but that basket retains only ${compromise.maxAchievablePreferenceRetainedPercent.toFixed(0)}% of an unconstrained best-case score (quote this figure as given; do not estimate others). The optimizer therefore compared the best basket at each achievable minimum price and stopped where pushing the price higher starts to cost much more of the other objectives for each extra point of price. The basket above is that best compromise: a weighted-average secondary median price of ${compromise.knee.pricePercent.toFixed(2)}% of NAV, retaining ${compromise.knee.preferenceRetainedPercent.toFixed(0)}% of an unconstrained best-case score.\n`;
          portfolioContext += `TWO DIFFERENT PERCENTAGES — keep them apart: ${compromise.knee.pricePercent.toFixed(2)}% is the weighted-average secondary median price (% of NAV); ${compromise.knee.preferenceRetainedPercent.toFixed(0)}% is the Objective Score Retained (share of an unconstrained best-case score, i.e. the best basket for the objectives with no minimum price). State them in separate sentences, each with its own label. Never describe the price as a share of the user's objectives or constraints.\n`;
          portfolioContext += `TRADE-OFF FRONTIER (show as a table titled "Trade-Off: Minimum Average Price vs Objectives"; columns exactly: "Weighted-Average Price (% of NAV)", "Objective Score Retained", "Shadow Price", "Funds to Sell"). Directly under the table add these notes, as written:\n`;
          // Separate paragraphs, after a blank line below the table (client: not squished).
          portfolioContext += `  (blank line after the table)\n`;
          portfolioContext += `  Notes:\n`;
          portfolioContext += `  "Objective Score Retained" measures how much of your ideal sale outcome survives the minimum-price requirement. 100% is the best basket for your objectives with no minimum price, and ${compromise.knee.preferenceRetainedPercent.toFixed(0)}% means the selected basket keeps ${compromise.knee.preferenceRetainedPercent.toFixed(0)}% of that unconstrained best-case score.\n`;
          portfolioContext += `  "Shadow Price" is the rate at which the Objective Score would improve if the minimum average price were relaxed by one unit. A sharp rise means each extra point of price has become expensive.\n`;
          portfolioContext += `  Together they show what the price requirement costs: if the score drops sharply compared to the unconstrained basket, the requirement is forcing a much weaker sale.\n`;
          portfolioContext += `Frontier rows (price | score retained | shadow price | funds to sell):\n`;
          compromise.frontier.forEach((p) => {
            portfolioContext += `  - ${p.pricePercent.toFixed(2)}% | ${p.preferenceRetainedPercent.toFixed(0)}% | ${p.shadowPrice === null ? 'n/a (maximum price)' : p.shadowPrice.toFixed(2)} | ${p.funds.map((f) => `${f.name} $${(f.cashRaised / 1e6).toFixed(2)}M`).join(' + ')}${p.pricePercent === compromise.knee.pricePercent ? '  <= compromise' : ''}\n`;
          });
        }
        portfolioContext += `Funds in Optimized Basket (in the Executive Summary, give each fund in this form — the % of the fund's NAV sold and the price are different figures):\n`;
        optResult.soldFunds.forEach(f => {
          const pf = f.pricePercent !== undefined ? f.pricePercent : (f.secondaryPricePercent !== undefined ? f.secondaryPricePercent : (100 - (f.expectedDiscount || 0)));
          portfolioContext += `  - ${f.name}: Sell ${Number(f.pctOfFundSold).toFixed(2)}% of ${f.name}'s NAV ($${(f.navSold / 1e6).toFixed(2)}M NAV) at a secondary median price of ${pf.toFixed(2)}% of NAV, estimated to raise approximately $${(f.cashRaised / 1e6).toFixed(2)}M.`;
          portfolioContext += ` Remaining NAV: $${(f.remainingNav / 1e6).toFixed(2)}M. Uncalled Eliminated: $${(f.uncalledEliminated / 1e6).toFixed(1)}M. Annual Distribution Rate: ${f.annualDistRate}%. Annual Total Return: ${f.annualTotalReturn}%.\n`;
        });
        portfolioContext += `Uncalled Commitments Eliminated by This Sale: $${(optResult.uncalledEliminated / 1e6).toFixed(1)}M\n`;
        portfolioContext += `Remaining Portfolio Quarterly Distributions After Sale: $${(optResult.remainingDistributions / 1e6).toFixed(2)}M\n`;
        portfolioContext += `Remaining Portfolio NAV After Sale: $${(optResult.remainingPortfolioNav / 1e6).toFixed(2)}M\n`;
        // Every matrix row precomputed: the model was copying rows from the previous answer's
        // matrix (a fund's proceeds from the last basket next to this basket's remaining NAV).
        const soldById = new Map(optResult.soldFunds.map((f) => [f.id, f]));
        portfolioContext += `TRADE-OFF MATRIX ROWS (copy these figures into the Fund-by-Fund Trade-Off Matrix; Fund | Price % of NAV | Initial NAV $M | Sale Structure | Secondary Proceeds $M | Remaining NAV $M | Retained % of Fund NAV — in the Total row that column is the retained % of portfolio NAV):\n`;
        for (const f of portfolio) {
          const s = soldById.get(f.id);
          const nav = Number(f.nav) || 0;
          const remaining = s ? s.remainingNav : nav;
          const price = Number(f.secondaryPricePercent ?? (100 - (f.expectedDiscount || 0)));
          const structure = !s ? 'Hold' : remaining <= 1 ? 'Sell' : 'Partial';
          portfolioContext += `  - ${f.name} | ${price.toFixed(2)} | ${(nav / 1e6).toFixed(2)} | ${structure} | ${((s ? s.cashRaised : 0) / 1e6).toFixed(2)} | ${(remaining / 1e6).toFixed(2)} | ${nav > 0 ? ((remaining / nav) * 100).toFixed(2) : '0.00'}\n`;
        }
        portfolioContext += `  - Total | ${optResult.blendedPricePercent.toFixed(2)} (weighted-average of the funds sold) | ${(portfolio.reduce((t, f) => t + (Number(f.nav) || 0), 0) / 1e6).toFixed(2)} | ${optResult.soldFunds.length} funds sold | ${(optResult.cashRaised / 1e6).toFixed(2)} | ${(optResult.remainingPortfolioNav / 1e6).toFixed(2)} | ${((optResult.remainingPortfolioNav / portfolio.reduce((t, f) => t + (Number(f.nav) || 0), 0)) * 100).toFixed(2)}\n`;
      }

      if (optResult.postSaleFunds && optResult.postSaleFunds.length > 0) {
        portfolioContext += `\nPOST-SALE REMAINING PORTFOLIO SUMMARY (GROUND TRUTH TABLE VALUES):\n`;
        optResult.postSaleFunds.forEach(f => {
          portfolioContext += `  - ${f.name}: Remaining NAV = $${(f.remainingNav / 1e6).toFixed(2)}M | Called % = ${f.calledPct.toFixed(1)}% ($${(f.calledAmt / 1e6).toFixed(2)}M) | Uncalled % = ${f.uncalledPct.toFixed(1)}% ($${(f.uncalledAmt / 1e6).toFixed(2)}M) | Total Commitment = $${(f.commitment / 1e6).toFixed(2)}M | New Portfolio Weight = ${f.newPortfolioWeight.toFixed(2)}% | Post-Sale Quarterly Dist = $${(f.quarterlyDist / 1e6).toFixed(2)}M | Status = ${f.saleStatus}\n`;
        });
        portfolioContext += `  - Portfolio Total: Remaining NAV = $${(optResult.remainingPortfolioNav / 1e6).toFixed(2)}M | Called % = ${optResult.portfolioCalledPct.toFixed(1)}% ($${(optResult.totalRemainingCalled / 1e6).toFixed(2)}M) | Uncalled % = ${optResult.portfolioUncalledPct.toFixed(1)}% ($${(optResult.totalRemainingUncalled / 1e6).toFixed(2)}M) | Total Commitment = $${(optResult.remainingPortfolioCommitment / 1e6).toFixed(2)}M | New Portfolio Weight = 100.00% | Total Post-Sale Quarterly Dist = $${(optResult.remainingDistributions / 1e6).toFixed(2)}M\n`;
        // Per-fund allocation limit (portfolio managers are judged on drift from target weights).
        if (optResult.maxAllocationPct) {
          const relaxedAlloc = (optResult.relaxedConstraints || []).find((r) => r.constraint === 'maxAllocation');
          const limit = relaxedAlloc ? relaxedAlloc.applied : optResult.maxAllocationPct;
          const heldIds = new Set((optResult.allocationConflicts || []).map((f) => f.name));
          // Largest fund the limit applies to; held funds over it are reported as a CONFLICT.
          const largest = [...optResult.postSaleFunds].filter((f) => !heldIds.has(f.name))
            .sort((a, b) => b.newPortfolioWeight - a.newPortfolioWeight)[0];
          const over = optResult.postSaleFunds.filter((f) => f.newPortfolioWeight > limit + 0.01 && !heldIds.has(f.name));
          if (relaxedAlloc) {
            portfolioContext += `\nBEST COMPROMISE ON THE ALLOCATION LIMIT: the requested ${formatPct(relaxedAlloc.requested)}% maximum remaining allocation cannot be met while raising $${(targetCash / 1e6).toFixed(2)}M — the over-weight funds would have to be sold down by more than the cash target. The tightest limit that works at this cash target is ${formatPct(relaxedAlloc.applied)}%, and the basket uses it. Open the Executive Summary with: "Since your objectives and constraints are in conflict, our optimization model seeks the best compromise solution." Then state the requested and applied limits.\n`;
          }
          portfolioContext += `\nMAXIMUM REMAINING ALLOCATION PER FUND: ${formatPct(limit)}% of the post-sale portfolio NAV${relaxedAlloc ? ` (relaxed from the requested ${formatPct(relaxedAlloc.requested)}%)` : ''} (a constraint in the optimization). `;
          portfolioContext += over.length
            ? `Over the limit after the sale: ${over.map((f) => `${f.name} ${f.newPortfolioWeight.toFixed(2)}%`).join(', ')}.\n`
            : `Every remaining fund${heldIds.size ? ' that can be sold' : ''} is within it; the largest is ${largest.name} at ${largest.newPortfolioWeight.toFixed(2)}%.\n`;
          if ((optResult.requiredAllocationSales || []).length) {
            portfolioContext += `To stay within the limit the optimizer had to sell at least: ${optResult.requiredAllocationSales.map((f) => `${f.name} $${(f.cashRaised / 1e6).toFixed(2)}M`).join(', ')}. Explain this.\n`;
          } else {
            portfolioContext += `No fund needed to be sold down to meet the limit, so the limit did not change the basket. Say so in one sentence.\n`;
          }
          if ((optResult.allocationConflicts || []).length) {
            portfolioContext += `CONFLICT: ${optResult.allocationConflicts.map((f) => f.name).join(', ')} ${optResult.allocationConflicts.length === 1 ? 'is a held fund that stays' : 'are held funds that stay'} above the limit (it cannot be sold, as instructed). Ask which instruction takes priority.\n`;
          }
          portfolioContext += `In the Post-Sale Remaining Portfolio Summary, put the limit in the weight column's header, e.g. "New Weight % (limit ${formatPct(limit)}%)". Do not add a separate status or "within limit" column.\n`;
        }
      }

      if (!optResult.feasible) {
        const blendedPortfolioPrice = summary.blendedSecondaryPricePercent;
        portfolioContext += `\n=== OPTIMIZER RESULT: NO FEASIBLE SALE BASKET ===\n`;
        portfolioContext += `The backend optimizer found NO combination of the attached funds that raises $${(targetCash / 1e6).toFixed(2)}M while keeping the weighted-average secondary median price at or above ${minPriceFloorPct.toFixed(2)}% of NAV${distMatch ? ` and preserving at least $${(minDist / 1e6).toFixed(2)}M of quarterly distributions` : ''}.\n`;
        portfolioContext += `For reference: total portfolio NAV is $${(summary.totalNav / 1e6).toFixed(2)}M and the whole-portfolio weighted-average secondary median price estimate is ${blendedPortfolioPrice.toFixed(2)}% of NAV.\n`;
        if ((optResult.heldFunds || []).length) {
          portfolioContext += `Held funds (never sold, as instructed): ${optResult.heldFunds.map((f) => f.name).join(', ')}.\n`;
        }
        if (optResult.maxAllocationPct && optResult.requiredAllocationCash > targetCash) {
          portfolioContext += `Allocation limit: keeping every fund within ${formatPct(optResult.maxAllocationPct)}% of the portfolio requires selling at least $${(optResult.requiredAllocationCash / 1e6).toFixed(2)}M from over-weight funds (${optResult.requiredAllocationSales.map((f) => `${f.name} $${(f.cashRaised / 1e6).toFixed(2)}M`).join(', ')}), which is more than the $${(targetCash / 1e6).toFixed(2)}M cash target. Explain this.\n`;
        }
        if ((optResult.allocationConflicts || []).length) {
          portfolioContext += `Conflict: ${optResult.allocationConflicts.map((f) => f.name).join(', ')} must be held but would stay above the ${formatPct(optResult.maxAllocationPct)}% allocation limit.\n`;
        }
        if (typeof optResult.maxDistributionsKept === 'number') {
          portfolioContext += `Highest quarterly distributions that can be kept while raising $${(targetCash / 1e6).toFixed(2)}M at the ${formatPct(minPriceFloorPct)}% minimum average price: $${(optResult.maxDistributionsKept / 1e6).toFixed(2)}M per quarter (selling ${optResult.maxDistributionsBasket.map((f) => `${f.name} $${(f.cashRaised / 1e6).toFixed(2)}M`).join(' + ')}). Quote this as the highest distribution floor that works at this cash target.\n`;
        }
        portfolioContext += `\nINSTRUCTION FOR AI RESPONSE:\n`;
        portfolioContext += `1. State clearly that the stated constraints cannot all be met with this portfolio. DO NOT invent, estimate or present a sale basket, fund allocation, proceeds figure or post-sale table.\n`;
        portfolioContext += `2. Explain which constraint is binding using only the figures above, and ask the user which constraint to relax (lower cash target, lower minimum price, lower distribution floor, or longer timeline).\n`;
        portfolioContext += `3. Use "Annual Distribution Rate" (never "yield") and treat all figures as estimates; never use the words "exact", "exactly", "recommend", "recommended", "recommendation", "blended" or "hard constraint".\n`;
        portfolioContext += `4. Do not ask whether the minimum price applies to the average or to each fund: it does not change this outcome.\n`;
      } else {
      // For the other reading of the minimum price (every fund individually at or above it).
      const fundsBelowFloor = portfolio.filter((f) => {
        const pct = f.secondaryPricePercent !== undefined ? f.secondaryPricePercent : (100 - (f.expectedDiscount || 0));
        return pct < minPriceFloorPct;
      });
      const fundsBelowFloorText = fundsBelowFloor.length
        ? `${fundsBelowFloor.map((f) => `${f.name || f.id} (${(f.secondaryPricePercent ?? 0).toFixed(2)}%)`).join(', ')} could not be sold`
        : 'the result is unchanged, because every fund is priced at or above it on its own';
      portfolioContext += `\nOPTIMIZATION INSTRUCTION FOR AI RESPONSE:\n`;
      // Client (27 Nov): answers must be consistent — the same sections in the same order every
      // time, following the 25 Nov layout he approved. The model was choosing its own layout.
      portfolioContext += `ANSWER STRUCTURE — use exactly these sections, in this order, with these headings, every time:\n`;
      portfolioContext += `  A. "## Executive Summary" — as described in the numbered instructions below.\n`;
      portfolioContext += `  B. "## Optimization Results" — four short paragraphs (at most three sentences each), in this order:\n`;
      portfolioContext += `     1) "The optimized portfolio to sell into the secondary market, given the stated objectives and constraints, consists of [each fund with its strategy in brackets]." Then whether the cash target is met and whether the minimum average price is met; if it is not, give the highest achievable weighted-average price.\n`;
      portfolioContext += `     2) The objectives the optimizer applied and how they were weighted.\n`;
      portfolioContext += `     3) How the basket is built, in plain words (see METHOD above).\n`;
      portfolioContext += `     4) Why the basket stops where it does (for a compromise) or that the minimum average price is met, plus one sentence each on held funds, the allocation limit or the distribution requirement if they apply.\n`;
      portfolioContext += `     Then the sub-heading "### Funds to Sell" and under it a table with columns Fund | NAV Sold ($M) | Secondary Median Price Estimate (% of NAV) | Secondary Proceeds ($M), one row per fund sold and a "Basket Total" row with the weighted-average price. Do not list the funds again as bullets or as "Funds sold:" lines.\n`;
      portfolioContext += `  C. "## Trade-Off: Minimum Average Price vs Objectives" with its notes — only when the minimum average price cannot be reached and objectives other than price apply.\n`;
      portfolioContext += `  D. "## Fund-by-Fund Trade-Off Matrix".\n`;
      portfolioContext += `  E. "## Sell Rationale: …" then "## Hold Rationale: …".\n`;
      portfolioContext += `  F. "## Post-Sale Remaining Portfolio Summary".\n`;
      portfolioContext += `  G. "## Risk Profile" — the risk profile table for the funds, then the closing question.\n`;
      portfolioContext += `  Use these headings word for word, and add no other sections (no separate risks, highlights or summary sections).\n`;
      portfolioContext += `1. MINIMUM PRICE IS AN AVERAGE: ${optResult.compromise ? `The requested ${formatPct(minPriceFloorPct)}% minimum average price cannot be reached for this cash target. Say so plainly at the top of the Executive Summary, give the highest achievable weighted-average price, and ${optResult.objective === 'price' ? 'present that highest-price basket as the optimization result. Ask whether they would accept it or a lower cash target. ' : 'open the Executive Summary with: "Since your objectives and constraints are in conflict, our optimization model seeks the best compromise solution." Then say the requested minimum cannot be reached and give the highest achievable weighted-average price; list each fund in the basket in the "Sell X% of Fund N\'s NAV ($A M NAV) at a secondary median price of P% of NAV, estimated to raise approximately $C M" form; then give the basket\'s weighted-average secondary median price and, in a separate sentence, the share of an unconstrained best-case score it retains (see TWO DIFFERENT PERCENTAGES). In one plain sentence say why it stops there: pushing the price higher gives up much more of the other objectives for each extra point. Ask whether they would accept the compromise, a lower cash target, or the maximum-price basket. '}` : ''}The ${formatPct(minPriceFloorPct)}% minimum price is the minimum average price across all funds sold together. A fund priced below it on its own may still be included if the basket's average price clears it. Never call the minimum price, or any fund, a "hard constraint", and never describe a fund as excluded by it.\n`;
      portfolioContext += `2. MULTI-FUND OPTIMIZATION: The optimized portfolio to sell into the secondary market given the objectives and constraints is the multi-fund basket identified above. Present it as a single integrated optimization result, not as separate "Primary" and "Best" single-fund alternatives. Use language like: "The optimized portfolio to sell into the secondary market, given the stated objectives and constraints, consists of [Fund X] and [Fund Y]..."\n`;
      portfolioContext += `3. CONSTRAINT WEIGHTING: ${optResult.compromise ? 'The basket is the compromise described above (it does not meet the requested minimum).' : 'The basket always meets the minimum average price.'} ${optResult.objective === 'price'
        ? 'Within that, the only objective was the highest weighted-average price; the user stated no other preferences. Do not claim any other objective was optimized.'
        : optResult.appliedWeights && new Set((optResult.appliedCriteria || []).map((c) => Math.round((optResult.appliedWeights[c] || 0) * 1000))).size > 1
          ? `Within that, the optimizer used the user's custom weights: ${(optResult.appliedCriteria || []).map((c) => `${c} ${Math.round((optResult.appliedWeights[c] || 0) * 100)}%`).join(', ')}. State these weights; do not claim any other objective was optimized.`
          : `Within that, the optimizer gave equal weight to these objectives only: ${(optResult.appliedCriteria || []).join(', ') || 'none (no feasible basket)'}. Do not claim any other objective was optimized, and do not rank one applied objective above another.`} Present each applied objective's outcome explicitly.\n`;
      // Whether the average-vs-each-fund reading of the minimum changes this result.
      const soldBelowFloor = (optResult.soldFunds || []).filter((f) => (f.pricePercent ?? 100) < minPriceFloorPct);
      const noFundClears = fundsBelowFloor.length === portfolio.length;
      // "Minimum average price": the user already chose the average reading (client policy), so
      // the per-fund reading is noise.
      const userSaidAverage = /\baverage\b/i.test(carriedPriceFrom ? `${userText}\n${carriedPriceFrom}` : userText);
      if (userSaidAverage) {
        portfolioContext += `4. MINIMUM-PRICE DEFINITION: The user asked for a minimum average price, so it is applied to the weighted-average price across all funds sold together. State that once; do not describe what would happen if each fund had to clear it on its own, and do not ask which definition is meant.\n`;
      } else if (optResult.compromise || noFundClears) {
        portfolioContext += `4. MINIMUM-PRICE DEFINITION: Do not ask whether the minimum applies to the average or to each fund — ${noFundClears ? 'no fund is priced at or above it on its own, so only the average reading is possible' : 'it does not change this outcome'}.\n`;
      } else if (soldBelowFloor.length === 0) {
        portfolioContext += `4. MINIMUM-PRICE DEFINITION: In one sentence, state that the ${formatPct(minPriceFloorPct)}% minimum was applied as the minimum average price across the funds sold, and that every fund in this basket also clears it on its own, so the result is the same under either reading. Do not ask the user to confirm the definition.\n`;
      } else {
        portfolioContext += `4. STATE THE MINIMUM-PRICE DEFINITION: The definition changes this result (${soldBelowFloor.map((f) => `${f.name} at ${f.pricePercent.toFixed(2)}%`).join(', ')} ${soldBelowFloor.length === 1 ? 'is' : 'are'} below the minimum on ${soldBelowFloor.length === 1 ? 'its' : 'their'} own), so in the Executive Summary state that the ${formatPct(minPriceFloorPct)}% minimum was applied as the minimum average price across the funds sold together, give the other reading in one sentence (if every fund sold must be at or above ${formatPct(minPriceFloorPct)}% on its own, ${fundsBelowFloorText}), and ask the user to confirm which definition they intend.\n`;
      }
      portfolioContext += `5. FUND-BY-FUND TRADE-OFF MATRIX: Provide a clear table stating for EACH fund and total portfolio: Secondary Median Price Estimate (% of NAV), Initial NAV ($M), Sale Structure (Sell / Hold / Partial), Secondary Proceeds ($M), Remaining NAV ($M), Retained % of Fund NAV (use this column name), and Impact on Annual Distribution Rate & Uncalled Commitments. In the total row, the price column is the weighted-average secondary median price of the funds sold (${optResult.blendedPricePercent.toFixed(2)}%), not the whole portfolio's average; write numbers, including 0, in every cell.\n`;
      portfolioContext += `6. POST-SALE REMAINING PORTFOLIO SUMMARY: After the trade-off matrix, provide the "Post-Sale Remaining Portfolio Summary" table (this is the standard institutional term — not "Post-Sale Portfolio Impact"). For each remaining fund include: Fund name, Remaining NAV ($M), Called % and Called Amount ($M), Uncalled % and Uncalled Amount ($M), Total Commitment ($M), New Portfolio Weight % (each fund's remaining NAV as % of total remaining portfolio NAV), and Post-Sale Quarterly Distribution ($M).\n`;
      portfolioContext += `7. TERMINOLOGY: Use "Annual Distribution Rate" (NEVER "yield" or "highest-yielding" — these are bond terms). Use "Annual Total Return" (not "yield"). Use "$${(targetCash / 1e6).toFixed(0)}M" or "approximately $${(targetCash / 1e6).toFixed(0)}M" (NEVER "exactly"). Never put "~" in front of a number (not used on Wall Street): write "$75.00M" in tables and "approximately $75.00M" in sentences. All proceeds are estimates.\n`;
      portfolioContext += `8. CONSISTENCY: All arithmetic must match the optimizer figures above. DO NOT recalculate or contradict these numbers.\n`;
      portfolioContext += `9. DESCRIPTIVE TABLE TITLES: Give every table a title that says what it shows. After the trade-off matrix, add two short rationale tables, titled "Sell Rationale: …" and "Hold Rationale: …" (a colon, never a dash — every table title uses the "Title: detail" format), where the words after the colon describe what the funds in that table actually have in common according to the VERIFIED RANKING FACTS (write your own; do not reuse a stock phrase that does not fit, e.g. do not call a fund with a mid-ranked uncalled commitment a "highest uncalled" fund). Each row: fund, the figures that drove the decision (Annual Total Return, Annual Distribution Rate, Uncalled Commitment), and a one-line reason. If a fund is in the basket mainly because its higher price lifts the basket average price to the minimum, say that as its reason. Name only objectives the optimizer applied. In these reasons too, never write "yield" (say "Annual Distribution Rate" or "distributions"), and always write "basket average price" — never a bare "basket average" (e.g. "would lower the basket average price", not "would weaken the basket average").\n`;
      portfolioContext += `10. WORDING AND FORMAT (client review): Call the price the "weighted-average secondary median price" — never "blended". In the Executive Summary and the Optimization Results, list every fund sold with its own secondary median price estimate, NAV sold and proceeds, so the weighted average is supported. Title the results section "Optimization Results" — never "Final Recommendation" — and never use the words "recommend" or "recommendation" (they imply a regulated advisor); say "the optimization result" or "the optimized basket". Do not add elementary explanations such as "cents per dollar of NAV" or "in practical terms". Never use the words "exact" or "exactly" — write "sits at 92.50%", not "sits at exactly 92.50%"; all figures are estimates. Keep table titles, column headers and cell text short so nothing wraps (a few words per text cell). Never name the optimization technique ("Lagrange", "multiplier", "linear program"). For this sale, do not mention the whole portfolio's combined weighted-average price (it is not the price of anything being sold). Do not add sentences that only restate a result already given (e.g. "even the maximum-price basket does not reach it") or that say Annual Distribution Rates are unchanged on the retained interests.\n`;
      portfolioContext += `11. READABILITY (client review): Start a new paragraph for each new topic, with at most three sentences per paragraph (the method description, for example, is two or three short paragraphs, not one block). Leave a blank line between a table and any text or "Notes:" below it. In the notes under the trade-off table, "Objective Score Retained" and "Shadow Price" each get their own paragraph. Always name the price explicitly: "basket average price" or "weighted-average price", never a bare "basket average" or "average". Refer to each constraint in the user's own terms, not shorthand: the allocation limit is the "maximum target allocation percentage" or "maximum remaining allocation per fund" (never "cap"), and the distribution requirement is the "minimum quarterly distributions".\n`;
      }
      soldIdsForRanking = new Set((optResult.soldFunds || []).map((f) => f.id));
    }
    if (PORTFOLIO_SALE_RE.test(userText)) {
      portfolioContext += `\nINSTRUCTION SCOPE: The optimizer applied only the constraints in the latest message (holds, weights, allocation limit, minimum price, distribution floor)${carriedPriceFrom ? ', plus the minimum price carried over from an earlier message as noted above' : ''}. Do not apply or assume constraints from earlier turns; if earlier turns set others, say in one sentence that they were not applied this time and ask whether to add them. Figures in earlier answers belong to other baskets: take every number for this answer from the optimizer block above, never from a previous answer. This is a new request, not a correction: do not call the result "corrected" or "updated".\n`;
    }
    portfolioContext += describeFundRankings(portfolio, soldIdsForRanking);
  }

  if (isSaleWithoutPortfolio) portfolioContext += NO_PORTFOLIO_INSTRUCTION;

  let finalPrompt = FUNDSXP_SYSTEM_PROMPT + buildSourceLabelContext(contextDocs) + knowledgeContext + portfolioContext;
  if (ragConfig.chainOfThought) {
    finalPrompt += '\n' + FUNDSXP_COT_PROMPT;
  }
  return finalPrompt;
}

// Older saved assistant messages may contain streamed reasoning wrapped in <thinking> or
// <mm:think> tags. Drop it before resending history: it wastes tokens and re-feeds the model
// its own internal working on proprietary formulas.
export function stripReasoningBlocks(content) {
  return stripReasoningText(content);
}

// Long chats degrade this model: with several 15-20k-character reports in the history it began
// writing its planning into the answer and producing corrupted text. Only the latest answers
// are needed in full; the engines re-supply the numbers every turn.
const FAILED_REPLY_NOTICE_RE = /^(?:Error: [^\n]*|_Response stopped\._|No answer was returned for this request\.[^\n]*)$/;
const FULL_RECENT_ANSWERS = 2;
const OLDER_ANSWER_MAX_CHARS = 4000;

export function normalizeMessages(messages, ragConfig = {}) {
  if (!Array.isArray(messages)) return [];
  const valid = messages
    .filter((message) => message && (message.role === 'user' || message.role === 'assistant') && typeof message.content === 'string')
    // The app saves a notice when a reply fails ("Error: …", "_Response stopped._", "No answer
    // was returned…") so the chat shows what happened. They are not answers: leave them out.
    .filter((message) => !(message.role === 'assistant' && FAILED_REPLY_NOTICE_RE.test(message.content.trim())));

  const answerIdxs = valid.flatMap((m, i) => (m.role === 'assistant' ? [i] : []));
  const fullAnswers = new Set(answerIdxs.slice(-FULL_RECENT_ANSWERS));
  const attachmentIdxs = valid.flatMap((m, i) => (m.role === 'user' && parseAttachedMessage(m.content) ? [i] : []));
  const latestAttachmentIdx = attachmentIdxs.length ? attachmentIdxs[attachmentIdxs.length - 1] : -1;
  // A new sale request gets a fresh basket from the optimizer. Earlier optimization answers stay
  // out of the context: the model kept copying their figures into the new answer (a previous
  // basket's Fund 6 weight given as this basket's allocation limit). The user's own earlier
  // messages are kept, so carried-over instructions can still be mentioned.
  const lastUser = [...valid].reverse().find((m) => m.role === 'user');
  const isNewSaleRequest = Boolean(lastUser) && PORTFOLIO_SALE_RE.test(getUserText(removePortfolioData(lastUser.content)));
  const OPTIMIZATION_ANSWER_RE = /Optimization Results|OPTIMIZED|weighted-average secondary median price of the funds sold|Trade-Off Matrix/i;

  const activeMessages = valid.map((message, i) => {
    if (message.role === 'assistant') {
      if (isNewSaleRequest && i < valid.length - 1 && OPTIMIZATION_ANSWER_RE.test(message.content)) {
        return { role: 'assistant', content: '[Earlier optimization answer for a different request omitted. Its figures do not apply to the new request.]' };
      }
      let content = stripReasoningBlocks(message.content);
      if (!fullAnswers.has(i) && content.length > OLDER_ANSWER_MAX_CHARS) {
        content = `${content.slice(0, OLDER_ANSWER_MAX_CHARS)}\n\n[Earlier answer shortened.]`;
      }
      return { role: 'assistant', content };
    }
    const attached = parseAttachedMessage(message.content);
    if (!attached) return { role: 'user', content: message.content };
    // Keep the most recent file's text (follow-ups may ask about it); older files become a
    // short note. The portfolio JSON is never sent: the engines receive it directly.
    return {
      role: 'user',
      content: i === latestAttachmentIdx
        ? formatAttachedMessage(attached)
        : `[Attached file earlier in this chat: ${attached.fileName}]\n\n${attached.userText}`,
    };
  });

  if (ragConfig.contextSummarization) {
    // Tighten context window to last 8 messages and limit message characters to 4,000 to prevent context bloating
    return activeMessages
      .slice(-8)
      .map((message) => ({ role: message.role, content: message.content.slice(0, 4000) }));
  }

  return activeMessages
    .slice(-30)
    .map((message) => ({ role: message.role, content: message.content.slice(0, 20_000) }));
}
