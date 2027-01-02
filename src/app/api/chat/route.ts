import { currentUser, snapshot } from "@/lib/session";
import { bumpUsage } from "@/lib/store";
// FundsXP AI engine (ported from FundsXPAI/server): builds the system prompt from the pricing
// engines, portfolio optimizer and knowledge base, then calls MiniMax through OpenRouter.
import { buildSystemMessage, normalizeMessages, parseAttachedMessage } from "@/lib/fundsxp/orchestrator.mjs";
import { requestMiniMax } from "@/lib/fundsxp/minimax.mjs";

// A 10-fund optimization measured 20k+ hidden reasoning tokens before the answer starts,
// so the model can take several minutes. 60s cut those replies off.
export const maxDuration = 300;

type Msg = { role: "user" | "assistant"; content: string };

// FundsXPAI's default RAG settings (src/App.tsx). Fixed here: Sabrina has no settings panel.
const RAG_CONFIG = {
  snippets: true,
  chainOfThought: true,
  xmlContext: false,
  functionCalling: false,
  contextSummarization: false,
};

// Same notices the FundsXPAI client adds (src/hooks/useOpenAIStream.ts). Sabrina's client reads
// plain text, so the server appends them.
const TRUNCATION_NOTE =
  "\n\n---\n_This answer reached the maximum response length and may be incomplete. Ask me to continue for the rest._";
const CUT_OFF_NOTE =
  "\n\n---\n_This answer was cut off before it finished and may be incomplete. Ask me to continue, or send the question again._";
const EMPTY_RESPONSE_NOTE = "No answer was returned for this request. Please try again, or rephrase the question.";

function demoReply(last: string) {
  return `**Demo mode.** The AI model is not connected on this deployment, so this is an illustrative response.

You asked: "${last.slice(0, 160)}"

Here is how Sabrina would approach it:

1. **Clarify the goal.** How much liquidity do you need, by when, and what must be protected (cash flow, realized gains or losses, exposure)?
2. **Gather the inputs.** For each fund: NAV, cost basis, unfunded commitment, vintage and strategy.
3. **Model scenarios.** Rank sale, NAV loan and structured options against your constraints.
4. **Show the math.** Every gain, loss and cash-flow figure explained in plain English.
5. **Route on approval.** Nothing is sent to buyers without your explicit approval.

Share your portfolio details and Sabrina will run the numbers. Illustrative only. Not investment advice.`;
}

/** OpenAI-style SSE (data: {choices:[{delta:{content}}]}) to the plain text Sabrina's chat reads. */
function sseToText(sse: ReadableStream<Uint8Array>): ReadableStream<Uint8Array> {
  const enc = new TextEncoder();
  const dec = new TextDecoder();
  return new ReadableStream({
    async start(c) {
      const reader = sse.getReader();
      let buffer = "";
      let wrote = false;
      let finish: string | null = null;
      let failed = false;

      const handle = (line: string) => {
        const clean = line.trim();
        if (!clean.startsWith("data: ") || clean === "data: [DONE]") return;
        let parsed: { error?: { message?: string }; choices?: { delta?: { content?: string }; finish_reason?: string | null }[] };
        try {
          parsed = JSON.parse(clean.slice(6));
        } catch {
          return;
        }
        // OpenRouter reports some failures inside an HTTP 200 stream.
        if (parsed.error) {
          failed = true;
          c.enqueue(enc.encode(`${wrote ? "\n\n" : ""}Error: ${parsed.error.message || "The model returned an error."}`));
          wrote = true;
          return;
        }
        const choice = parsed.choices?.[0];
        if (choice?.finish_reason) finish = choice.finish_reason;
        const token = choice?.delta?.content ?? "";
        if (token) {
          wrote = true;
          c.enqueue(enc.encode(token));
        }
      };

      try {
        for (;;) {
          const { value, done } = await reader.read();
          if (value) {
            buffer += dec.decode(value, { stream: !done });
            const lines = buffer.split("\n");
            buffer = lines.pop() || "";
            for (const line of lines) handle(line);
          }
          if (done) break;
        }
        if (buffer.trim()) handle(buffer);
        if (!wrote) c.enqueue(enc.encode(EMPTY_RESPONSE_NOTE));
        else if (!failed && finish === "length") c.enqueue(enc.encode(TRUNCATION_NOTE));
        else if (!failed && !finish) c.enqueue(enc.encode(CUT_OFF_NOTE));
      } catch {
        c.enqueue(enc.encode(wrote ? CUT_OFF_NOTE : "Sorry, Sabrina hit an error reaching the model. Please try again."));
      }
      c.close();
    },
    cancel() {
      void sse.cancel().catch(() => {});
    },
  });
}

export async function POST(req: Request) {
  const u = await currentUser(req);
  if (!u) return Response.json({ error: "Please log in to continue.", code: "auth" }, { status: 401 });

  const me = snapshot(u);
  if (me.trialExpired) return Response.json({ error: "Your free trial has ended. Choose a plan to keep using Sabrina.", code: "trial_expired" }, { status: 402 });
  if (me.usage.limit !== null && me.usage.used >= me.usage.limit) {
    return Response.json({ error: `You have used all ${me.usage.limit} prompts for today. Upgrade for unlimited prompts.`, code: "limit" }, { status: 429 });
  }

  const body = (await req.json().catch(() => null)) as { messages?: Msg[]; contextFiles?: unknown[] } | null;
  const messages = (body?.messages ?? []).filter(
    (m) => (m.role === "user" || m.role === "assistant") && typeof m.content === "string" && m.content.trim(),
  );
  const latest = messages[messages.length - 1];
  if (!latest || latest.role !== "user") return Response.json({ error: "Empty prompt." }, { status: 400 });

  // Attachments are a paid feature: refuse a new one from a plan without upload.
  if (!me.plan.upload && parseAttachedMessage(latest.content)) {
    return Response.json({ error: "Document upload is available on paid plans.", code: "limit" }, { status: 403 });
  }

  await bumpUsage(u);
  const after = snapshot(u);
  const headers = {
    "content-type": "text/plain; charset=utf-8",
    "cache-control": "no-store",
    "x-usage-used": String(after.usage.used),
    "x-usage-limit": after.usage.limit === null ? "" : String(after.usage.limit),
  };

  const enc = new TextEncoder();
  if (!process.env.OPENROUTER_API_KEY) {
    const words = demoReply(latest.content).split(/(\s+)/);
    const stream = new ReadableStream({
      async start(c) {
        for (const w of words) {
          c.enqueue(enc.encode(w));
          await new Promise((r) => setTimeout(r, 12));
        }
        c.close();
      },
    });
    return new Response(stream, { headers });
  }

  const contextFiles = Array.isArray(body?.contextFiles) ? body.contextFiles : [];
  const systemContent = await buildSystemMessage(latest.content, RAG_CONFIG, contextFiles, messages);
  const apiMessages = [{ role: "system", content: systemContent }, ...normalizeMessages(messages, RAG_CONFIG)];

  try {
    // req.signal aborts when the browser disconnects, so we stop paying for unread tokens.
    const result = await requestMiniMax(apiMessages, req.signal);
    if (!result.stream) {
      return Response.json({ error: result.error.message, code: result.error.code }, { status: result.status });
    }
    return new Response(sseToText(result.stream), { headers });
  } catch {
    if (req.signal.aborted) return new Response(null, { status: 499 });
    return Response.json({ error: "The chat service is temporarily unavailable. Please try again shortly." }, { status: 502 });
  }
}
