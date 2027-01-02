// Ported from FundsXPAI server/index.mjs: the OpenRouter / MiniMax call settings, unchanged
// except the HTTP-Referer and X-Title headers, which now name this site.
import { stripReasoningFromSse } from './reasoningFilter.mjs';

const OPENROUTER_URL = 'https://openrouter.ai/api/v1/chat/completions';
const CHAT_MODEL = 'minimax/minimax-m3';
// Output budget shared by hidden reasoning and the visible answer. MiniMax ignores the
// reasoning caps (max_tokens and effort): a 10-fund optimization measured 21-25k reasoning
// tokens plus ~4.5k answer tokens, so 8,000 left the reply empty. 64k leaves headroom; most
// replies use far less, and only tokens actually generated are billed.
const CHAT_MAX_TOKENS = 64000;
const EMPTY_ANSWER_RETRY_NOTE =
  '\n\nIMPORTANT: Your previous attempt at this reply produced no visible answer. Reply now with the final answer only. Do not write any reasoning, planning or <thinking> tags.';

function openRouterHeaders() {
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${process.env.OPENROUTER_API_KEY}`,
    'HTTP-Referer': process.env.SITE_URL || 'http://localhost:3000',
    'X-Title': 'Sabrina',
  };
}

// Second attempt used when the streamed reply had no visible text (the model spent its budget
// reasoning, or left a reasoning block unclosed with nothing recoverable). It streams too, so
// the user sees the answer as it is written instead of waiting a minute or more for all of it.
// Returns the SSE body, or null if the request failed.
export async function fetchFallbackStream(apiMessages, signal) {
  const [system, ...rest] = apiMessages;
  const response = await fetch(OPENROUTER_URL, {
    signal,
    method: 'POST',
    headers: openRouterHeaders(),
    body: JSON.stringify({
      model: CHAT_MODEL,
      messages: [{ ...system, content: system.content + EMPTY_ANSWER_RETRY_NOTE }, ...rest],
      stream: true,
      max_tokens: CHAT_MAX_TOKENS,
      reasoning: { effort: 'low', exclude: true },
    }),
  });
  if (!response.ok || !response.body) {
    console.error(`Empty-answer fallback: OpenRouter returned HTTP ${response.status}`);
    return null;
  }
  return response.body;
}

/**
 * The main chat request, as FundsXPAI's handleChat sends it, with the same error mapping.
 * Returns { stream } (OpenAI-style SSE with hidden reasoning removed and the empty-answer
 * retry wired in) or { status, error: { message, code } }.
 */
export async function requestMiniMax(apiMessages, signal) {
  if (!process.env.OPENROUTER_API_KEY) {
    return { status: 500, error: { message: 'Server OpenRouter API key is not configured.', code: 'missing_api_key' } };
  }

  const upstream = await fetch(OPENROUTER_URL, {
    signal,
    method: 'POST',
    headers: openRouterHeaders(),
    body: JSON.stringify({
      model: CHAT_MODEL,
      messages: apiMessages,
      stream: true,
      max_tokens: CHAT_MAX_TOKENS,
      // Model still reasons internally, but OpenRouter does not return the reasoning
      // tokens, so they never reach the browser (it references proprietary formulas).
      // MiniMax ignores the reasoning cap; CHAT_MAX_TOKENS is what actually bounds it.
      reasoning: { max_tokens: 1500, exclude: true },
      // No temperature override: at 0.2 this reasoning model looped in its hidden reasoning
      // until it hit the token limit and returned an empty reply (3 of 7 test runs). Answer
      // consistency comes from the fixed ANSWER STRUCTURE in the system prompt instead.
    }),
  });

  if (!upstream.ok || !upstream.body) {
    const errorBody = await upstream.json().catch(() => null);
    let errorCode = 'unknown';
    let errorMessage = 'Failed to fetch response from OpenRouter/MiniMax.';

    if (upstream.status === 401) {
      errorCode = 'invalid_api_key';
      errorMessage = 'The OpenRouter API key configured on the server is invalid.';
    } else if (upstream.status === 429) {
      const oaiCode = errorBody?.error?.code || '';
      const oaiMsg = errorBody?.error?.message || '';
      if (oaiCode === 'insufficient_quota' || oaiMsg.includes('quota')) {
        errorCode = 'quota_exceeded';
        errorMessage = "The server's OpenRouter API quota has been exceeded.";
      } else {
        errorCode = 'rate_limited';
        errorMessage = 'The server is currently rate-limited by OpenRouter. Please try again in a moment.';
      }
    }
    return { status: upstream.status || 502, error: { message: errorMessage, code: errorCode } };
  }

  return {
    stream: stripReasoningFromSse(upstream.body, {
      fallback: () => fetchFallbackStream(apiMessages, signal),
    }),
  };
}
