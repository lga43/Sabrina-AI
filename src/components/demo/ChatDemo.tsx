"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowUp, Check, ChevronDown, Loader2 } from "lucide-react";
import { DEMO_SCENARIOS, type DemoScenario } from "@/content/demo";
import { DEMO_DISCLAIMER } from "@/content/site";
import { LogoMark } from "@/components/ui/Logo";
import { useRequestAccess } from "@/components/forms/RequestAccessProvider";
import { track } from "@/lib/analytics";

type Phase = "idle" | "typing" | "thinking" | "streaming" | "done";
type View = {
  id: string;
  phase: Phase;
  typed: number;
  think: number; // index of the thinking step in progress
  words: number;
  rows: number;
  metrics: boolean;
  work: boolean;
};

const blank = (id: string): View => ({ id, phase: "idle", typed: 0, think: 0, words: 0, rows: 0, metrics: false, work: false });
const full = (s: DemoScenario): View => ({
  id: s.id, phase: "done", typed: s.prompt.length, think: s.thinking.length,
  words: s.intro.split(" ").length, rows: s.rows.length, metrics: true, work: true,
});

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/**
 * Scripted, no-backend chat UI. It only consumes the DemoScenario shape,
 * so a real streaming backend can later produce the same view state.
 */
export function ChatDemo() {
  const { open } = useRequestAccess();
  const [view, setView] = useState<View>(blank(DEMO_SCENARIOS[0].id));
  const [showWork, setShowWork] = useState(false);
  const token = useRef(0);
  const root = useRef<HTMLDivElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const reduced = useRef(false);
  const autoplayed = useRef(false);

  const scenario = DEMO_SCENARIOS.find((s) => s.id === view.id) ?? DEMO_SCENARIOS[0];

  const run = useCallback(async (s: DemoScenario) => {
    const me = ++token.current;
    const alive = () => token.current === me;
    setShowWork(false);

    if (reduced.current) {
      setView(full(s));
      return;
    }

    setView({ ...blank(s.id), phase: "typing" });
    for (let i = 1; i <= s.prompt.length; i++) {
      await sleep(16);
      if (!alive()) return;
      setView((v) => ({ ...v, typed: i }));
    }
    await sleep(350);
    if (!alive()) return;

    setView((v) => ({ ...v, phase: "thinking", think: 0 }));
    for (let i = 1; i <= s.thinking.length; i++) {
      await sleep(620);
      if (!alive()) return;
      setView((v) => ({ ...v, think: i }));
    }
    await sleep(250);
    if (!alive()) return;

    setView((v) => ({ ...v, phase: "streaming" }));
    const total = s.intro.split(" ").length;
    for (let i = 1; i <= total; i++) {
      await sleep(26);
      if (!alive()) return;
      setView((v) => ({ ...v, words: i }));
    }
    for (let i = 1; i <= s.rows.length; i++) {
      await sleep(260);
      if (!alive()) return;
      setView((v) => ({ ...v, rows: i }));
    }
    await sleep(300);
    if (!alive()) return;
    setView((v) => ({ ...v, metrics: true }));
    await sleep(450);
    if (!alive()) return;
    setView((v) => ({ ...v, work: true, phase: "done" }));
  }, []);

  // Respect reduced motion, and autoplay the first scenario once the demo is on screen.
  useEffect(() => {
    reduced.current = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const el = root.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting && !autoplayed.current) {
          autoplayed.current = true;
          setTimeout(() => run(DEMO_SCENARIOS[0]), reduced.current ? 0 : 500);
          io.disconnect();
        }
      },
      { threshold: 0.35 },
    );
    io.observe(el);
    // Fallback: if the observer never fires, still start so the hero is never an empty box.
    const fallback = setTimeout(() => {
      if (!autoplayed.current) {
        autoplayed.current = true;
        run(DEMO_SCENARIOS[0]);
      }
    }, 3500);
    const tokenRef = token;
    const playedRef = autoplayed;
    return () => {
      io.disconnect();
      clearTimeout(fallback);
      tokenRef.current++; // cancel any running script on unmount / effect re-run
      playedRef.current = false; // so a re-run (StrictMode, Fast Refresh) can autoplay again
    };
  }, [run]);

  // Keep the newest content in view inside the chat window only.
  const promptDone = view.typed === scenario.prompt.length;
  const introDone = view.words === scenario.intro.split(" ").length;
  useEffect(() => {
    const el = scroller.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: reduced.current ? "auto" : "smooth" });
  }, [promptDone, introDone, view.think, view.rows, view.metrics, view.work, showWork, view.phase]);

  const busy = view.phase !== "idle" && view.phase !== "done";
  const showUser = view.phase !== "idle";
  const showThinking = ["thinking", "streaming", "done"].includes(view.phase);
  const introWords = scenario.intro.split(" ");

  return (
    <div ref={root} className="on-dark overflow-hidden rounded-[22px] border border-night-line bg-night text-night-ink shadow-[var(--shadow-frame)]">
      {/* title bar */}
      <div className="flex items-center justify-between border-b border-night-line px-4 py-3 sm:px-5">
        <div className="flex items-center gap-2.5">
          <LogoMark className="size-6 text-accent-bright" />
          <span className="font-serif text-lg leading-none">Sabrina</span>
        </div>
        <span className="rounded-full border border-amber/40 bg-amber/10 px-2.5 py-1 font-mono text-[0.65rem] tracking-[0.1em] text-amber uppercase">Illustrative</span>
      </div>

      {/* conversation */}
      <div
        ref={scroller}
        role="log"
        aria-label="Sabrina demo conversation"
        aria-busy={busy}
        className="h-[560px] space-y-6 overflow-y-auto overscroll-contain px-4 py-6 sm:h-[520px] sm:px-8"
      >
        {!showUser && (
          <div className="flex h-full flex-col items-center justify-center text-center">
            <p className="font-serif text-3xl text-night-ink">What liquidity do you need?</p>
            <p className="mt-2 text-night-mute">Pick a scenario below to see Sabrina work.</p>
          </div>
        )}

        {showUser && (
          <div className="flex justify-end">
            <p className={`max-w-[88%] rounded-2xl rounded-br-md bg-night-3 px-4 py-3 text-[0.97rem] sm:max-w-[70%] ${view.phase === "typing" ? "caret" : ""}`}>
              {scenario.prompt.slice(0, view.typed)}
            </p>
          </div>
        )}

        {showThinking && (
          <div className="fade-up max-w-2xl">
            {view.phase === "thinking" ? (
              <ul className="space-y-2 text-sm">
                {scenario.thinking.slice(0, Math.min(view.think + 1, scenario.thinking.length)).map((t, i) => {
                  const doneStep = i < view.think;
                  return (
                    <li key={t} className={`fade-up flex items-center gap-2.5 ${doneStep ? "text-night-mute" : "text-night-ink"}`}>
                      {doneStep ? <Check className="size-4 text-accent-bright" aria-hidden /> : <Loader2 className="size-4 animate-spin text-accent-bright" aria-hidden />}
                      {t}
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="flex items-center gap-2 text-sm text-night-mute">
                <Check className="size-4 text-accent-bright" aria-hidden />
                {scenario.thoughtFor}
              </p>
            )}
          </div>
        )}

        {(view.phase === "streaming" || view.phase === "done") && (
          <div className="space-y-5">
            <p className="max-w-2xl text-[1.02rem] leading-relaxed">{introWords.slice(0, view.words).join(" ")}</p>

            {view.rows > 0 && (
              <div className="fade-up">
                <p className="eyebrow mb-2 !text-night-mute">{scenario.tableTitle}</p>
                <div className="overflow-x-auto rounded-xl border border-night-line">
                  <table className="tnum w-full min-w-[560px] border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-b border-night-line bg-night-2 text-night-mute">
                        {scenario.columns.map((c) => (
                          <th key={c.key} scope="col" className={`px-3.5 py-2.5 font-medium ${c.align === "right" ? "text-right" : ""}`}>{c.label}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {scenario.rows.slice(0, view.rows).map((r, ri) => (
                        <tr key={ri} className="fade-up border-b border-night-line/70 last:border-0">
                          {scenario.columns.map((c, ci) => (
                            <td
                              key={c.key}
                              className={`px-3.5 py-3 ${c.align === "right" ? "text-right font-mono" : ""} ${ci === 0 && ri === 0 ? "border-l-2 border-accent-bright" : ""} ${
                                String(r[c.key]).startsWith("+") ? "text-accent-bright" : ""
                              } ${String(r[c.key]).startsWith("−") ? "text-amber" : ""}`}
                            >
                              {r[c.key]}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {view.metrics && (
              <div className="fade-up grid gap-3 sm:grid-cols-3">
                {scenario.metrics.map((m) => (
                  <div key={m.label} className="rounded-xl border border-night-line bg-night-2 px-4 py-3.5">
                    <p className="text-xs text-night-mute">{m.label}</p>
                    <p className="tnum mt-1 font-serif text-3xl leading-none text-night-ink">{m.value}</p>
                    {m.note && <p className="mt-1.5 text-xs text-accent-bright">{m.note}</p>}
                  </div>
                ))}
              </div>
            )}

            {view.work && (
              <div className="fade-up space-y-4">
                <div>
                  <button
                    type="button"
                    aria-expanded={showWork}
                    onClick={() => {
                      setShowWork((v) => !v);
                      if (!showWork) track("show_your_work_open", { scenario: scenario.id });
                    }}
                    className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full border border-night-line px-4 text-sm text-night-ink transition-colors hover:border-night-mute hover:bg-night-2"
                  >
                    Show your work
                    <ChevronDown className={`size-4 transition-transform duration-200 ${showWork ? "rotate-180" : ""}`} aria-hidden />
                  </button>
                  {showWork && (
                    <ol className="fade-up mt-3 max-w-2xl space-y-2.5 rounded-xl border border-night-line bg-night-2 p-4 text-sm leading-relaxed text-night-mute">
                      {scenario.work.map((w, i) => (
                        <li key={i} className="flex gap-3">
                          <span className="tnum mt-0.5 font-mono text-xs text-accent-bright">{String(i + 1).padStart(2, "0")}</span>
                          <span>{w}</span>
                        </li>
                      ))}
                    </ol>
                  )}
                </div>
                <p className="max-w-2xl text-[0.97rem] text-night-mute">{scenario.outro}</p>
                <button
                  type="button"
                  onClick={() => {
                    track("demo_approve_route", { scenario: scenario.id });
                    open("demo-approve");
                  }}
                  className="inline-flex h-12 cursor-pointer items-center gap-2 rounded-full bg-accent-bright px-6 font-medium text-night transition-colors duration-200 hover:bg-white"
                >
                  Approve &amp; route
                  <ArrowUp className="size-4 rotate-45" aria-hidden />
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* composer */}
      <div className="border-t border-night-line bg-night-2/60 px-4 pt-4 pb-4 sm:px-8">
        <div className="mb-3 flex flex-wrap gap-2" role="group" aria-label="Example scenarios">
          {DEMO_SCENARIOS.map((s) => {
            const active = s.id === view.id && view.phase !== "idle";
            return (
              <button
                key={s.id}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  track("demo_scenario_select", { scenario: s.id });
                  run(s);
                }}
                className={`min-h-11 cursor-pointer rounded-full border px-4 py-2 text-left text-[0.85rem] leading-snug transition-colors duration-200 ${
                  active ? "border-accent-bright/60 bg-accent-bright/10 text-night-ink" : "border-night-line text-night-mute hover:border-night-mute hover:text-night-ink"
                }`}
              >
                {s.chip}
              </button>
            );
          })}
        </div>
        <div className="flex items-center gap-3 rounded-2xl border border-night-line bg-night px-4 py-3">
          <p className="min-w-0 flex-1 truncate text-[0.95rem] text-night-mute">{busy || view.phase === "done" ? "Ask a follow-up…" : "Choose a scenario above or describe your goal…"}</p>
          <span aria-hidden className="inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-night-3 text-night-mute">
            <ArrowUp className="size-4" />
          </span>
        </div>
        <p className="mt-3 text-center text-[0.72rem] text-night-mute">{DEMO_DISCLAIMER}</p>
      </div>
    </div>
  );
}
