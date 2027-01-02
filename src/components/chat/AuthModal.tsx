"use client";

import { useEffect, useRef, useState } from "react";
import { CheckCircle2, ShieldCheck, X } from "lucide-react";
import type { Me } from "./ChatApp";
import { track } from "@/lib/analytics";

const SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;

declare global {
  interface Window {
    turnstile?: { render: (el: HTMLElement, o: Record<string, unknown>) => string; reset: (id?: string) => void; remove: (id?: string) => void };
  }
}

const field =
  "mt-1.5 h-11 w-full rounded-lg border border-[#333] bg-[#141414] px-3.5 text-[15px] text-white outline-none placeholder:text-[#6b6b6b] focus:border-[#3b6cf6]";

export function AuthModal({
  initial,
  note,
  hasPending,
  onClose,
  onLoggedIn,
}: {
  initial: "signup" | "login";
  note?: string;
  hasPending: boolean;
  onClose: () => void;
  onLoggedIn: (me: Me) => void;
}) {
  const [mode, setMode] = useState<"signup" | "login">(initial);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [answer, setAnswer] = useState("");
  const [challenge, setChallenge] = useState<{ question: string; token: string } | null>(null);
  const [tsToken, setTsToken] = useState("");
  const [error, setError] = useState("");
  const [info, setInfo] = useState(note ?? "");
  const [busy, setBusy] = useState(false);
  const tsRef = useRef<HTMLDivElement>(null);
  const tsId = useRef<string | undefined>(undefined);
  const first = useRef<HTMLInputElement>(null);

  const loadChallenge = () => {
    fetch("/api/auth/challenge", { cache: "no-store" })
      .then((r) => r.json())
      .then((c: { question: string; token: string }) => setChallenge(c))
      .catch(() => setError("Could not load the human check. Refresh and try again."));
  };

  // Human check: Cloudflare Turnstile when configured, otherwise a simple signed question.
  useEffect(() => {
    if (mode !== "signup") return;
    if (!SITE_KEY) {
      loadChallenge();
      return;
    }
    let cancelled = false;
    const mount = () => {
      if (cancelled || !tsRef.current || !window.turnstile) return;
      tsId.current = window.turnstile.render(tsRef.current, { sitekey: SITE_KEY, theme: "dark", callback: (t: string) => setTsToken(t) });
    };
    if (window.turnstile) mount();
    else {
      const s = document.createElement("script");
      s.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
      s.async = true;
      s.onload = mount;
      document.head.appendChild(s);
    }
    return () => {
      cancelled = true;
      if (tsId.current) window.turnstile?.remove(tsId.current);
    };
  }, [mode]);

  useEffect(() => {
    first.current?.focus();
  }, [mode]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  const switchTo = (m: "signup" | "login") => {
    setMode(m);
    setError("");
    setInfo("");
  };

  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError("");
    setBusy(true);
    const website = (new FormData(e.currentTarget).get("website") as string) ?? "";
    try {
      if (mode === "signup") {
        const r = await fetch("/api/auth/signup", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ email, password, website, turnstile: tsToken, token: challenge?.token, answer }),
        });
        const j = (await r.json()) as { ok?: boolean; error?: string; code?: string };
        if (!r.ok) {
          setError(j.error ?? "Could not create the account.");
          if (j.code === "exists") switchTo("login");
          else if (j.code === "human") {
            setAnswer("");
            setTsToken("");
            if (SITE_KEY) window.turnstile?.reset(tsId.current);
            else loadChallenge();
          }
          return;
        }
        track("auth_signup", {});
        setMode("login");
        setPassword("");
        setAnswer("");
        setInfo("Account created. Log in to continue.");
      } else {
        const r = await fetch("/api/auth/login", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ email, password }),
        });
        const j = (await r.json()) as { me?: Me; error?: string };
        if (!r.ok || !j.me) {
          setError(j.error ?? "Could not log in.");
          return;
        }
        track("auth_login", {});
        onLoggedIn(j.me);
      }
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-labelledby="auth-title" className="relative w-full max-w-[420px] rounded-2xl border border-[#2a2a2a] bg-[#1a1a1a] p-6 shadow-2xl sm:p-8">
        <button type="button" aria-label="Close" onClick={onClose} className="absolute top-4 right-4 cursor-pointer rounded-full p-1.5 text-[#999] hover:text-white">
          <X className="size-5" />
        </button>

        <div role="tablist" aria-label="Account" className="mb-6 grid grid-cols-2 rounded-lg bg-[#111] p-1 text-sm font-semibold">
          {(["signup", "login"] as const).map((m) => (
            <button
              key={m}
              type="button"
              role="tab"
              aria-selected={mode === m}
              onClick={() => switchTo(m)}
              className={`cursor-pointer rounded-md py-2 transition-colors ${mode === m ? "bg-[#2a2a2a] text-white" : "text-[#8a8a8a] hover:text-white"}`}
            >
              {m === "signup" ? "Create account" : "Log in"}
            </button>
          ))}
        </div>

        <h2 id="auth-title" className="font-serif text-2xl">{mode === "signup" ? "Create your free account" : "Welcome back"}</h2>
        <p className="mt-1.5 text-sm text-[#9a9a9a]">
          {mode === "signup"
            ? "Takes a few seconds. Verify you are human, then log in to ask Sabrina."
            : hasPending
              ? "Log in and your prompt will be sent right away."
              : "Log in to ask Sabrina."}
        </p>

        {info && (
          <p role="status" className="mt-4 flex items-center gap-2 rounded-lg border border-[#1d4d3a] bg-[#10261d] px-3.5 py-2.5 text-sm text-[#86efac]">
            <CheckCircle2 className="size-4 shrink-0" aria-hidden /> {info}
          </p>
        )}

        <form onSubmit={submit} className="mt-5 space-y-4" noValidate>
          <div aria-hidden className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
            <label>Website<input type="text" name="website" tabIndex={-1} autoComplete="off" /></label>
          </div>
          <div>
            <label htmlFor="auth-email" className="text-sm font-medium">Email</label>
            <input ref={first} id="auth-email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} className={field} placeholder="you@firm.com" />
          </div>
          <div>
            <label htmlFor="auth-pw" className="text-sm font-medium">Password</label>
            <input id="auth-pw" type="password" autoComplete={mode === "signup" ? "new-password" : "current-password"} required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} className={field} placeholder={mode === "signup" ? "At least 8 characters" : "Your password"} />
          </div>

          {mode === "signup" && (
            <div>
              <p className="flex items-center gap-1.5 text-sm font-medium">
                <ShieldCheck className="size-4 text-[#60a5fa]" aria-hidden /> Verify you are human
              </p>
              {SITE_KEY ? (
                <div ref={tsRef} className="mt-2" />
              ) : (
                <div className="mt-2 flex items-center gap-3">
                  <label htmlFor="auth-human" className="shrink-0 rounded-lg border border-[#333] bg-[#141414] px-3.5 py-2.5 text-sm">{challenge?.question ?? "Loading…"}</label>
                  <input id="auth-human" inputMode="numeric" autoComplete="off" value={answer} onChange={(e) => setAnswer(e.target.value)} className={`${field} !mt-0`} placeholder="Answer" />
                </div>
              )}
            </div>
          )}

          {error && <p role="alert" className="text-sm text-[#fca5a5]">{error}</p>}

          <button type="submit" disabled={busy} className="h-11 w-full cursor-pointer rounded-lg bg-[#3b6cf6] text-sm font-semibold text-white transition-colors hover:bg-[#2f5bd9] disabled:opacity-60">
            {busy ? "Please wait…" : mode === "signup" ? "Create account" : "Log in"}
          </button>
        </form>

        <p className="mt-5 text-center text-xs text-[#7a7a7a]">
          By continuing you agree to the{" "}
          <a href="/terms" target="_blank" className="underline underline-offset-2 hover:text-white">Terms of Service</a>,{" "}
          <a href="/privacy" target="_blank" className="underline underline-offset-2 hover:text-white">Privacy Policy</a> and{" "}
          <a href="/disclaimer" target="_blank" className="underline underline-offset-2 hover:text-white">Disclaimer</a>. For qualified investors and institutions.
        </p>
      </div>
    </div>
  );
}
