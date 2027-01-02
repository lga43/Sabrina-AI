/**
 * Decide whether an uploaded file is an investment portfolio. A fast MiniMax model reads the
 * start of the file (MiniMax M3, the chat model, spends 20k+ reasoning tokens on any task, so it
 * is too slow and costly for a yes/no check). The FundsXP parser's fund-row count is passed in
 * as a hint, and is the fallback when the model can't be reached.
 */
const OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions";
export const CLASSIFIER_MODEL = "minimax/minimax-m3.1-flash";
const MAX_CHARS = 12000;

export type Verdict = {
  isPortfolio: boolean;
  confidence: number;
  /** Short title for the portfolio, or null. */
  name: string | null;
  reason: string;
  source: "ai" | "parser";
};

const SYSTEM = `You check files uploaded to a private-markets assistant.
Decide if the file is an investment portfolio: a list of holdings (private funds, companies or other securities) with values such as NAV, commitment, called capital, distributions or market value.
Pitch books, fund documents for a single fund, market reports, memos, contracts and financial statements are NOT portfolios.
Reply with JSON only: {"isPortfolio": boolean, "confidence": number from 0 to 1, "name": short title for the portfolio (max 60 characters) or null, "reason": one short sentence}.`;

/** Parse the model's JSON reply. Exported for tests. */
export function parseVerdict(content: string): Omit<Verdict, "source"> | null {
  const match = content.match(/\{[\s\S]*\}/);
  if (!match) return null;
  try {
    const j = JSON.parse(match[0]) as Record<string, unknown>;
    if (typeof j.isPortfolio !== "boolean") return null;
    const confidence = typeof j.confidence === "number" ? Math.min(1, Math.max(0, j.confidence)) : 0.5;
    const name = typeof j.name === "string" && j.name.trim() ? j.name.trim().slice(0, 80) : null;
    const reason = typeof j.reason === "string" ? j.reason.trim().slice(0, 300) : "";
    return { isPortfolio: j.isPortfolio, confidence, name, reason };
  } catch {
    return null;
  }
}

function parserVerdict(fundCount: number): Verdict {
  return fundCount > 0
    ? { isPortfolio: true, confidence: 0.6, name: null, reason: `The file lists ${fundCount} fund holding${fundCount === 1 ? "" : "s"}.`, source: "parser" }
    : { isPortfolio: false, confidence: 0.6, name: null, reason: "No fund holdings were found in the file.", source: "parser" };
}

export async function classifyPortfolio(fileName: string, text: string, fundCount: number): Promise<Verdict> {
  if (!process.env.OPENROUTER_API_KEY || !text.trim()) return parserVerdict(fundCount);
  try {
    const res = await fetch(OPENROUTER_URL, {
      method: "POST",
      signal: AbortSignal.timeout(30_000),
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${process.env.OPENROUTER_API_KEY}`,
        "HTTP-Referer": process.env.SITE_URL || "http://localhost:3000",
        "X-Title": "Sabrina",
      },
      body: JSON.stringify({
        model: CLASSIFIER_MODEL,
        max_tokens: 2000,
        reasoning: { effort: "minimal", exclude: true },
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: SYSTEM },
          {
            role: "user",
            content: `File name: ${fileName}\nFund rows found by our parser: ${fundCount}\n\n${text.slice(0, MAX_CHARS)}`,
          },
        ],
      }),
    });
    if (!res.ok) throw new Error(`OpenRouter HTTP ${res.status}`);
    const j = (await res.json()) as { choices?: { message?: { content?: string } }[] };
    const verdict = parseVerdict(j.choices?.[0]?.message?.content ?? "");
    if (!verdict) throw new Error("Unreadable classifier reply");
    return { ...verdict, source: "ai" };
  } catch (e) {
    console.error("Portfolio check failed, using the parser result:", e);
    return parserVerdict(fundCount);
  }
}
