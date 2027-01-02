/**
 * Server-side removal of model reasoning from the chat stream.
 *
 * With chain-of-thought enabled, the system prompt tells the model to write its working
 * inside <thinking>...</thinking> in the answer content. That working quotes the proprietary
 * scoring grids and formulas, so it must never reach the browser. This module strips those
 * blocks from OpenRouter's SSE stream before it is forwarded to the client.
 *
 * Tags can be split across stream chunks (e.g. "<thin" + "king>"), so the stripper keeps a
 * small tail buffer whenever the text could be the start of a tag.
 *
 * Models do not always balance the tags:
 *  - Reasoning can start with no opening tag and end with "</mm:think>". Everything before an
 *    orphan closing tag is reasoning, so the stripper holds the start of the reply back until
 *    it knows whether one is coming (a heading, an opening tag or enough text settles it).
 *  - An opening tag may never be closed, with the real answer written inside it. At the end of
 *    the stream the answer is recovered from the first markdown heading in that block.
 */

const OPEN_TAGS = ['<thinking>', '<mm:think>', '<think>'];
const CLOSE_TAGS = ['</thinking>', '</mm:think>', '</think>'];
const ANY_TAGS = [...OPEN_TAGS, ...CLOSE_TAGS];

// Untagged reasoning before an orphan closing tag is held back at most this long. Reasoning is
// capped at ~1,500 tokens upstream, so a real orphan tag arrives well within it.
const PRE_ANSWER_LIMIT = 12000;
// Answers start with a markdown heading ("## Executive Summary"); reasoning does not.
const HEADING_RE = /(^|\n)#{1,6}\s/;
const ANSWER_START_RE = /^#{1,3}\s*Executive Summary/gim;
const FIRST_HEADING_RE = /^#{1,6}\s/m;
const KEEP_ALIVE_INTERVAL_MS = 15_000;
// Tool-call markup the model sometimes emits instead of an answer (no tools are offered).
const TOOL_CALL_LEAK_RE = /<\/?tool_call>|<invoke\s|\]<\]minimax\[>\[/i;

function findFirstTag(text, tags) {
  let best = null;
  const lower = text.toLowerCase();
  for (const tag of tags) {
    const idx = lower.indexOf(tag);
    if (idx !== -1 && (best === null || idx < best.idx)) {
      best = { idx, tag };
    }
  }
  return best;
}

// Length of the longest suffix of `text` that is a proper prefix of one of `tags`.
function partialTagSuffixLength(text, tags) {
  const lower = text.toLowerCase();
  let longest = 0;
  for (const tag of tags) {
    for (let len = Math.min(tag.length - 1, lower.length); len > longest; len--) {
      if (lower.endsWith(tag.slice(0, len))) {
        longest = len;
        break;
      }
    }
  }
  return longest;
}

/**
 * Recovers the answer from an unclosed reasoning block: the last "Executive Summary" heading,
 * otherwise the first markdown heading. Returns '' when the block holds no answer.
 */
export function salvageAnswer(reasoning) {
  if (!reasoning) return '';
  let start = -1;
  for (const match of reasoning.matchAll(ANSWER_START_RE)) start = match.index;
  if (start === -1) {
    const first = reasoning.match(FIRST_HEADING_RE);
    if (first) start = first.index;
  }
  return start === -1 ? '' : reasoning.slice(start).trim();
}

/** Whole-text version of the stream stripper, for saved messages and exports. */
export function stripReasoningText(text) {
  if (typeof text !== 'string' || !text) return text || '';
  const s = createReasoningStripper();
  return (s.push(text) + s.flush()).trim();
}

export function createReasoningStripper() {
  let buffer = '';
  let inReasoning = false;
  let reasoningText = '';
  // Until the first visible text is released, an orphan closing tag may still turn up.
  let preAnswer = true;
  let emittedVisible = false;
  // After a reasoning block closes, swallow the blank lines that separate it from the answer,
  // even when they arrive in later chunks.
  let skipLeadingWhitespace = false;

  function emit(text) {
    let out = text;
    if (skipLeadingWhitespace) {
      out = out.replace(/^\s+/, '');
      if (out) skipLeadingWhitespace = false;
    }
    if (out.trim()) emittedVisible = true;
    return out;
  }

  // Decides whether the held-back start of the reply is reasoning. Returns true once settled.
  function settlePreAnswer(final) {
    const open = findFirstTag(buffer, OPEN_TAGS);
    const close = findFirstTag(buffer, CLOSE_TAGS);
    if (close && (!open || close.idx < open.idx)) {
      buffer = buffer.slice(close.idx + close.tag.length);
      skipLeadingWhitespace = true;
    } else if (!open && !final && !HEADING_RE.test(buffer) && buffer.length <= PRE_ANSWER_LIMIT) {
      return false;
    }
    preAnswer = false;
    return true;
  }

  function drain() {
    let output = '';
    for (;;) {
      if (!inReasoning) {
        const tag = findFirstTag(buffer, ANY_TAGS);
        if (tag) {
          output += emit(buffer.slice(0, tag.idx));
          buffer = buffer.slice(tag.idx + tag.tag.length);
          // A stray closing tag outside reasoning is dropped on its own.
          if (OPEN_TAGS.includes(tag.tag)) {
            inReasoning = true;
            reasoningText = '';
          }
          continue;
        }
        const keep = partialTagSuffixLength(buffer, ANY_TAGS);
        output += emit(buffer.slice(0, buffer.length - keep));
        buffer = buffer.slice(buffer.length - keep);
        return output;
      }

      const close = findFirstTag(buffer, CLOSE_TAGS);
      if (close) {
        buffer = buffer.slice(close.idx + close.tag.length);
        inReasoning = false;
        reasoningText = '';
        skipLeadingWhitespace = true;
        continue;
      }
      const keep = partialTagSuffixLength(buffer, CLOSE_TAGS);
      reasoningText += buffer.slice(0, buffer.length - keep);
      buffer = buffer.slice(buffer.length - keep);
      return output;
    }
  }

  function push(chunk) {
    buffer += chunk;
    if (preAnswer && !settlePreAnswer(false)) return '';
    return drain();
  }

  function flush() {
    // A reply that is only leaked tool-call markup (e.g. "]<]minimax[>[<tool_call>…") is not an
    // answer: drop it so the reply counts as empty and the fallback runs.
    if (preAnswer && !HEADING_RE.test(buffer) && TOOL_CALL_LEAK_RE.test(buffer)) buffer = '';
    if (preAnswer) settlePreAnswer(true);
    let rest = drain();
    if (inReasoning) {
      rest += emit(salvageAnswer(reasoningText + buffer));
      inReasoning = false;
      reasoningText = '';
    } else {
      rest += emit(buffer);
    }
    buffer = '';
    return rest;
  }

  return { push, flush, hasVisibleOutput: () => emittedVisible };
}

/**
 * Wraps an SSE body (web ReadableStream of bytes) and returns a new byte stream in which every
 * `delta.content` has reasoning blocks removed and every `delta.reasoning` field is dropped.
 *
 * `options.fallback` is an async function returning a replacement answer: either text or a
 * streamed SSE body, which is forwarded live through its own stripper. It is called once, at the
 * end of the stream, if nothing visible was produced (all reasoning, or the token budget ran out
 * while reasoning), so the user gets an answer instead of an empty bubble.
 */
export function stripReasoningFromSse(body, options = {}) {
  const decoder = new TextDecoder();
  const encoder = new TextEncoder();
  const stripper = createReasoningStripper();
  let lineBuffer = '';
  let lastChunkTemplate = null;
  // A finish event that arrives before any visible text is held until we know whether the
  // fallback replaces the reply (otherwise a 'length' finish would mark the fallback truncated).
  let heldFinishLine = null;
  let finished = false;
  // While the model reasons, every event is dropped. Send an SSE comment now and then instead,
  // so the browser's idle timeout and any proxies see a live connection.
  let lastSentAt = Date.now();

  function contentEvent(content, finishReason = null) {
    const event = lastChunkTemplate
      ? structuredClone(lastChunkTemplate)
      : { object: 'chat.completion.chunk', choices: [{ index: 0 }] };
    event.choices[0].delta = { content };
    event.choices[0].finish_reason = finishReason;
    return `data: ${JSON.stringify(event)}\n\n`;
  }

  function rewriteLine(line) {
    if (!line.startsWith('data: ') || line.trim() === 'data: [DONE]') {
      return line;
    }
    let parsed;
    try {
      parsed = JSON.parse(line.slice(6));
    } catch {
      return line;
    }
    const choice = parsed?.choices?.[0];
    const delta = choice?.delta;
    if (!delta) return line;

    delete delta.reasoning;
    delete delta.reasoning_details;
    lastChunkTemplate = parsed;

    if (typeof delta.content === 'string' && delta.content) {
      delta.content = stripper.push(delta.content);
    }
    if (choice.finish_reason && !stripper.hasVisibleOutput()) {
      heldFinishLine = `data: ${JSON.stringify(parsed)}`;
      return null;
    }
    if (!delta.content && !choice.finish_reason) {
      return null; // nothing visible left in this event
    }
    return `data: ${JSON.stringify(parsed)}`;
  }

  // Forwards a streamed retry (an SSE body) through its own stripper, minus its [DONE] line:
  // the outer stream sends the single [DONE]. Returns whether the retry showed anything.
  async function forwardFallbackStream(fallbackBody, enqueue) {
    let visible = false;
    const reader = stripReasoningFromSse(fallbackBody).getReader();
    let pending = '';
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      pending += decoder.decode(value, { stream: true });
      const lines = pending.split('\n');
      pending = lines.pop() ?? '';
      const kept = lines.filter((l) => l.trim() !== 'data: [DONE]');
      for (const l of kept) {
        if (visible || !l.startsWith('data: ')) continue;
        try {
          const content = JSON.parse(l.slice(6))?.choices?.[0]?.delta?.content;
          if (typeof content === 'string' && content.trim()) visible = true;
        } catch { /* not JSON */ }
      }
      if (kept.length) enqueue(kept.join('\n') + '\n');
    }
    if (pending && pending.trim() !== 'data: [DONE]') enqueue(pending + '\n');
    return visible;
  }

  // Releases held text, then the fallback if the reply is still empty, then the held finish
  // event (dropped when the retry answered, since the retry carries its own finish reason).
  async function finish(enqueue) {
    if (finished) return;
    finished = true;
    const rest = stripper.flush();
    if (rest) enqueue(contentEvent(rest));
    if (!stripper.hasVisibleOutput() && typeof options.fallback === 'function') {
      try {
        const result = await options.fallback();
        if (typeof result === 'string') {
          const text = stripReasoningText(result);
          if (text) {
            enqueue(contentEvent(text, 'stop'));
            return;
          }
        } else if (result && typeof result.getReader === 'function') {
          if (await forwardFallbackStream(result, enqueue)) return;
        }
      } catch (error) {
        console.error('Empty-answer fallback failed:', error);
      }
    }
    if (heldFinishLine) enqueue(`${heldFinishLine}\n\n`);
  }

  return new ReadableStream({
    async start(controller) {
      const enqueue = (text) => {
        lastSentAt = Date.now();
        controller.enqueue(encoder.encode(text));
      };
      const reader = body.getReader();
      try {
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          lineBuffer += decoder.decode(value, { stream: true });
          const lines = lineBuffer.split('\n');
          lineBuffer = lines.pop() ?? '';
          let out = [];
          for (const line of lines) {
            if (line.trim() === 'data: [DONE]') {
              // Send what is queued first so the fallback's events stay in order.
              if (out.length) enqueue(out.join('\n') + '\n');
              out = [];
              await finish(enqueue);
            }
            const rewritten = rewriteLine(line.replace(/\r$/, ''));
            if (rewritten !== null) out.push(rewritten);
          }
          if (out.length) enqueue(out.join('\n') + '\n');
          else if (Date.now() - lastSentAt >= KEEP_ALIVE_INTERVAL_MS) enqueue(': keep-alive\n\n');
        }
        lineBuffer += decoder.decode();
        const finalLine = lineBuffer ? rewriteLine(lineBuffer) : null;
        await finish(enqueue);
        if (finalLine) enqueue(finalLine + '\n');
        controller.close();
      } catch (error) {
        controller.error(error);
      }
    },
  });
}
