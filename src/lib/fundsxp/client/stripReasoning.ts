/**
 * Removes model reasoning from a finished message before it is shown or exported.
 * Mirrors stripReasoningText in server/reasoningFilter.mjs, which cleans the live stream;
 * this copy covers messages saved before that filter existed and anything that slips past it.
 *
 * Handles unbalanced tags the model sometimes produces:
 *  - an orphan closing tag: everything before it is reasoning and is dropped;
 *  - an opening tag that is never closed: the answer is recovered from the block's last
 *    "Executive Summary" heading (or its first heading), otherwise the block is dropped.
 */

const TAG_NAMES = '(?:thinking|mm:think|think)';
const OPEN_RE = new RegExp(`<${TAG_NAMES}>`, 'i');
const CLOSE_RE = new RegExp(`</${TAG_NAMES}>`, 'i');
const CLOSED_BLOCK_RE = new RegExp(`<${TAG_NAMES}>[\\s\\S]*?</${TAG_NAMES}>`, 'gi');
const STRAY_TAG_RE = new RegExp(`</?${TAG_NAMES}>`, 'gi');
const ANSWER_START_RE = /^#{1,3}\s*Executive Summary/gim;
const FIRST_HEADING_RE = /^#{1,6}\s/m;

function salvageAnswer(reasoning: string): string {
  let start = -1;
  for (const match of reasoning.matchAll(ANSWER_START_RE)) start = match.index ?? -1;
  if (start === -1) {
    const first = reasoning.match(FIRST_HEADING_RE);
    if (first?.index !== undefined) start = first.index;
  }
  return start === -1 ? '' : reasoning.slice(start).trim();
}

export function stripReasoning(text: string): string {
  if (!text) return '';
  let out = text;

  const open = out.search(OPEN_RE);
  const close = out.search(CLOSE_RE);
  if (close !== -1 && (open === -1 || close < open)) {
    const tag = out.slice(close).match(CLOSE_RE)![0];
    out = out.slice(close + tag.length);
  }

  out = out.replace(CLOSED_BLOCK_RE, '');

  const unclosed = out.search(OPEN_RE);
  if (unclosed !== -1) {
    const tag = out.slice(unclosed).match(OPEN_RE)![0];
    out = out.slice(0, unclosed) + salvageAnswer(out.slice(unclosed + tag.length));
  }

  return out.replace(STRAY_TAG_RE, '').trim();
}
