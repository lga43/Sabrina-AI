/**
 * What FundsXPAI's chat screen does to an answer before showing it (MessageBubble.tsx and
 * ChatWindow.tsx): drop model reasoning, apply the client's wording fixes, remove the
 * <executive_summary> tags, and pull out the <follow_ups> list so it shows as buttons.
 */
import { stripReasoning } from "./stripReasoning";
import { applyClientWording } from "./clientWording";
import { repairMarkdownTables } from "./tableUtils";

export function prepareAnswer(content: string): { text: string; followUps: string[] } {
  if (!content) return { text: "", followUps: [] };
  let text = applyClientWording(stripReasoning(content)).replace(/<\/?executive_summary>/gi, "").trim();

  let followUps: string[] = [];
  const match = text.match(/<follow_ups>([\s\S]*?)<\/follow_ups>/);
  if (match?.[1]) {
    try {
      const parsed: unknown = JSON.parse(match[1].trim().replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/i, "").trim());
      if (Array.isArray(parsed)) followUps = parsed.filter((q): q is string => typeof q === "string").slice(0, 3);
    } catch {
      /* not JSON: show no buttons */
    }
  }

  // Remove the block, including one still streaming in (no closing tag yet).
  const start = text.indexOf("<follow_ups>");
  if (start !== -1) {
    const end = text.indexOf("</follow_ups>", start);
    text = (text.slice(0, start) + (end === -1 ? "" : text.slice(end + "</follow_ups>".length))).trim();
  }

  return { text: repairMarkdownTables(text), followUps };
}
