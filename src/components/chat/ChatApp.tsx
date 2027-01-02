"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowUp, FileDown, RefreshCw, History, Landmark, LogOut, Lock, Menu, MessageSquarePlus, Paperclip, PanelLeft, Scale, Search, TrendingUp, Wallet, X } from "lucide-react";
import { AuthModal } from "./AuthModal";
import { PlansModal } from "./PlansModal";
import { PortfoliosModal } from "./PortfoliosModal";
import { Markdownish } from "./Markdownish";
import { prepareAnswer } from "@/lib/fundsxp/client/prepareAnswer";
import { track } from "@/lib/analytics";

export type Me = {
  email: string;
  plan: { id: string; name: string; upload: boolean };
  usage: { used: number; limit: number | null };
  trialEndsAt: number | null;
  trialExpired: boolean;
};
type Msg = { role: "user" | "assistant"; content: string };
type Chat = { id: string; title: string; at: number; messages: Msg[] };

/* The four starter boxes only fill the prompt box. They never navigate. */
const CARDS = [
  {
    title: "GP-led Secondaries",
    blurb: "Obtain secondary median price estimates and report grades for prospective continuation funds.",
    prompt: "Obtain secondary median price estimates and report grades for a prospective continuation fund.",
    Icon: Landmark,
    tone: "bg-[#1f1f3d] text-[#7b86f5]",
  },
  {
    title: "LP-led Secondaries",
    blurb: "Optimize fund portfolios to prepare for a secondary sale, NAV loan, or JV structured transaction.",
    prompt: "Help me optimize my fund portfolio to prepare for a secondary sale, NAV loan, or JV structured transaction.",
    Icon: Scale,
    tone: "bg-[#14284d] text-[#60a5fa]",
  },
  {
    title: "Secondary Pricing Reports",
    blurb: "Generate secondary median price estimates for private capital funds and private company holdings.",
    prompt: "Generate secondary median price estimates for private capital funds and private company holdings.",
    Icon: TrendingUp,
    tone: "bg-[#12303a] text-[#5eead4]",
  },
  {
    title: "Continuation Funds",
    blurb: "Evaluate whether to take cash or roll into a proposed continuation fund.",
    prompt: "Help me evaluate whether to take cash or roll into a proposed continuation fund.",
    Icon: RefreshCw,
    tone: "bg-[#2b2145] text-[#a78bfa]",
  },
];
const CHIPS = ["Access liquidity", "Manage risk", "Optimize returns", "Evaluate continuation funds"];

const PENDING = "sabrina_pending_prompt";

/* An uploaded file travels inside the user message in the FundsXP format, so the server's
   engines can find the portfolio again on later turns (and after a refresh):
     === ATTACHED FILE CONTENT (<name>) ===\n<text>\n\n[=== PORTFOLIO DATA (JSON) ===\n<json>\n\n]=== USER MESSAGE ===\n<typed text> */
const ATTACHED_RE = /^=== ATTACHED FILE CONTENT \((.*?)\) ===\n/;
const USER_MARKER = "=== USER MESSAGE ===";
const UPLOAD_ACCEPT = ".pdf,.docx,.xlsx,.csv,.txt,.md";
function splitAttachment(content: string): { fileName: string | null; text: string } {
  const m = content.match(ATTACHED_RE);
  if (!m) return { fileName: null, text: content };
  const i = content.lastIndexOf(USER_MARKER);
  return { fileName: m[1], text: i === -1 ? "" : content.slice(i + USER_MARKER.length).replace(/^\n/, "") };
}
const initials = (e: string) => e.slice(0, 2).toUpperCase();
const fmtDate = (t: number) => new Date(t).toLocaleDateString("en-US");
const newId = () =>
  typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

export function ChatApp() {
  const [me, setMe] = useState<Me | null | undefined>(undefined); // undefined = loading
  const [chats, setChats] = useState<Chat[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [modal, setModal] = useState<null | "signup" | "login" | "plans" | "portfolios">(null);
  const [exporting, setExporting] = useState(false);
  const [notice, setNotice] = useState("");
  const [authNote, setAuthNote] = useState("");
  const [side, setSide] = useState(false);
  const [searching, setSearching] = useState(false);
  const [q, setQ] = useState("");
  const [showAll, setShowAll] = useState(false);
  const [toast, setToast] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const taRef = useRef<HTMLTextAreaElement>(null);
  const meRef = useRef(me);
  useEffect(() => {
    meRef.current = me;
  });

  const storeKey = me ? `sabrina_chats_${me.email}` : null;

  // Load session
  useEffect(() => {
    fetch("/api/me", { cache: "no-store" })
      .then((r) => r.json())
      .then((j: { me: Me | null }) => {
        if (j.me) {
          try {
            setChats(JSON.parse(localStorage.getItem(`sabrina_chats_${j.me.email}`) ?? "[]") as Chat[]);
          } catch {
            /* ignore */
          }
        } else {
          const auth = new URLSearchParams(window.location.search).get("auth");
          if (auth === "login" || auth === "signup") {
            setModal(auth);
            window.history.replaceState(null, "", window.location.pathname);
          }
        }
        setMe(j.me);
      })
      .catch(() => setMe(null));
  }, []);

  const persist = useCallback(
    (next: Chat[]) => {
      setChats(next);
      if (!storeKey) return;
      try {
        localStorage.setItem(storeKey, JSON.stringify(next.slice(0, 50)));
      } catch {
        /* storage unavailable */
      }
    },
    [storeKey],
  );

  const active = useMemo(() => chats.find((c) => c.id === activeId) ?? null, [chats, activeId]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [active?.messages]);

  const flash = useCallback((m: string) => {
    setToast(m);
    setTimeout(() => setToast(""), 3200);
  }, []);

  /* Runs beside the chat request: the AI checks whether the upload is a portfolio and, if so,
     the server saves it to "Your portfolios". Failures stay quiet; the chat is unaffected. */
  const savePortfolio = useCallback(
    async (f: File) => {
      try {
        const fd = new FormData();
        fd.append("file", f);
        const r = await fetch("/api/portfolios", { method: "POST", body: fd });
        if (!r.ok) return;
        const j = (await r.json()) as { saved?: boolean; duplicate?: boolean; portfolio?: { name: string } };
        if (j.saved && j.portfolio) flash(j.duplicate ? `Already in Your portfolios: ${j.portfolio.name}` : `Saved to Your portfolios: ${j.portfolio.name}`);
      } catch {
        /* not saved; nothing to tell the user mid-chat */
      }
    },
    [flash],
  );

  const exportChat = async () => {
    if (!active || exporting) return;
    setExporting(true);
    try {
      const { downloadChatDocx } = await import("@/lib/export/chatDocx"); // docx is large: load on demand
      await downloadChatDocx(active.messages);
      track("chat_export");
    } catch {
      flash("The document could not be created. Please try again.");
    } finally {
      setExporting(false);
    }
  };

  const refreshMe = async () => {
    try {
      const j = (await (await fetch("/api/me", { cache: "no-store" })).json()) as { me: Me | null };
      setMe(j.me);
    } catch {
      /* ignore */
    }
  };

  const send = useCallback(
    async (text: string, base?: Chat[]) => {
      const prompt = text.trim();
      if (!prompt || busy) return;
      const current = meRef.current;
      if (!current) {
        // Guest: keep the prompt, ask them to create an account and verify they are human.
        try {
          sessionStorage.setItem(PENDING, prompt);
        } catch {
          /* ignore */
        }
        setAuthNote("");
        setModal("signup");
        track("chat_gate", { step: "signup" });
        return;
      }

      setNotice("");
      setBusy(true);
      setInput("");

      // Read an attached file first (portfolio files are priced by the server's engines).
      let content = prompt;
      const contextFiles: { portfolio: unknown }[] = [];
      const attached = base ? null : file;
      if (attached) {
        try {
          const fd = new FormData();
          fd.append("file", attached);
          const r = await fetch("/api/parse-file", { method: "POST", body: fd });
          const j = (await r.json().catch(() => ({}))) as { text?: string; portfolio?: unknown; error?: string; code?: string };
          if (!r.ok) {
            setInput(prompt);
            setBusy(false);
            if (j.code === "limit") setModal("plans");
            setNotice(j.error ?? "The file could not be read. Please try again.");
            return;
          }
          const portfolioBlock = j.portfolio ? `=== PORTFOLIO DATA (JSON) ===\n${JSON.stringify(j.portfolio)}\n\n` : "";
          content = `=== ATTACHED FILE CONTENT (${attached.name}) ===\n${j.text ?? ""}\n\n${portfolioBlock}${USER_MARKER}\n${prompt}`;
          if (j.portfolio) contextFiles.push({ portfolio: j.portfolio });
          setFile(null);
          void savePortfolio(attached);
        } catch {
          setInput(prompt);
          setBusy(false);
          setNotice("Network error while uploading. Please try again.");
          return;
        }
      }

      const list = base ?? chats;
      let chat = list.find((c) => c.id === activeId);
      if (!chat) chat = { id: newId(), title: prompt.slice(0, 60), at: Date.now(), messages: [] };
      const history: Msg[] = [...chat.messages, { role: "user", content }];
      const withReply: Chat = { ...chat, at: Date.now(), messages: [...history, { role: "assistant", content: "" }] };
      const others = list.filter((c) => c.id !== withReply.id);
      persist([withReply, ...others]);
      setActiveId(withReply.id);

      try {
        const res = await fetch("/api/chat", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ messages: history, contextFiles }),
        });
        if (!res.ok || !res.body) {
          const j = (await res.json().catch(() => ({}))) as { error?: string; code?: string };
          persist([{ ...withReply, messages: history }, ...others]);
          setInput(prompt);
          if (attached) setFile(attached);
          if (j.code === "auth") {
            setMe(null);
            setAuthNote("Your session ended. Please log in again.");
            setModal("login");
          } else if (j.code === "limit" || j.code === "trial_expired") {
            setNotice(j.error ?? "");
            setModal("plans");
            await refreshMe();
          } else setNotice(j.error ?? "Something went wrong. Please try again.");
          return;
        }
        const reader = res.body.getReader();
        const dec = new TextDecoder();
        let acc = "";
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          acc += dec.decode(value, { stream: true });
          const snapshot = acc;
          setChats((prev) => prev.map((c) => (c.id === withReply.id ? { ...c, messages: [...history, { role: "assistant", content: snapshot }] } : c)));
        }
        const final: Chat = { ...withReply, messages: [...history, { role: "assistant", content: acc }] };
        persist([final, ...others]);
        track("chat_prompt", { plan: current.plan.id });
        await refreshMe();
      } catch {
        setNotice("Network error. Please try again.");
      } finally {
        setBusy(false);
      }
    },
    [busy, chats, activeId, persist, file, savePortfolio],
  );

  // After login, send the prompt the visitor typed before the account gate.
  const afterLogin = (m: Me) => {
    setMe(m);
    setModal(null);
    let pending = "";
    try {
      pending = sessionStorage.getItem(PENDING) ?? "";
      sessionStorage.removeItem(PENDING);
    } catch {
      /* ignore */
    }
    if (pending) {
      meRef.current = m;
      let saved: Chat[] = [];
      try {
        saved = JSON.parse(localStorage.getItem(`sabrina_chats_${m.email}`) ?? "[]") as Chat[];
      } catch {
        /* ignore */
      }
      setChats(saved);
      setActiveId(null);
      setTimeout(() => void send(pending, saved), 0);
    }
  };

  const logout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    setMe(null);
    setChats([]);
    setActiveId(null);
  };

  const newChat = () => {
    setActiveId(null);
    setInput("");
    setNotice("");
    setSide(false);
    taRef.current?.focus();
  };

  const fillPrompt = (t: string) => {
    setInput(t);
    taRef.current?.focus();
  };

  const filtered = chats.filter((c) => c.title.toLowerCase().includes(q.toLowerCase()));
  const recent = showAll ? filtered : filtered.slice(0, 8);
  const limit = me?.usage.limit ?? null;
  const pct = me && limit ? Math.min(100, (me.usage.used / limit) * 100) : 0;
  const empty = !active || active.messages.length === 0;

  const nav = "flex w-full cursor-pointer items-center gap-3 rounded-lg px-3 py-3 text-left text-sm text-[#eaeaea] transition-colors hover:bg-[#1b1b1b]";

  const sidebar = (
    <aside className="flex h-full w-[260px] shrink-0 flex-col bg-[#0f0f0f] px-3.5 pt-5 pb-3.5">
      <div className="flex items-center justify-between pb-5 text-[15px] font-semibold">
        <Link href="/" aria-label="Sabrina Financial Solutions home" className="flex items-center gap-2.5">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/sabrina-symbol-white.png" alt="" className="h-8 w-auto" />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/sabrina-wordmark-white.png" alt="Sabrina" className="h-[18px] w-auto" />
        </Link>
        <button type="button" aria-label="Close sidebar" onClick={() => setSide(false)} className="cursor-pointer text-[#ddd] lg:hidden">
          <X className="size-5" />
        </button>
        <PanelLeft className="hidden size-5 text-[#777] lg:block" aria-hidden />
      </div>

      <nav>
        <button type="button" className={nav} onClick={newChat}>
          <MessageSquarePlus className="size-[17px] text-[#cfcfcf]" /> New chat
        </button>
        <button type="button" className={nav} onClick={() => setSearching((v) => !v)}>
          <Search className="size-[17px] text-[#cfcfcf]" /> Search history
        </button>
        {searching && (
          <input
            autoFocus
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search chats"
            className="mx-1 mb-1 w-[calc(100%-0.5rem)] rounded-lg border border-[#2a2a2a] bg-[#161616] px-3 py-2 text-sm text-white outline-none placeholder:text-[#777] focus:border-[#3b6cf6]"
          />
        )}
        <button
          type="button"
          className={nav}
          onClick={() => {
            if (!me) return setModal("signup");
            if (!me.plan.upload) return setModal("plans");
            setSide(false);
            setModal("portfolios");
          }}
        >
          <Wallet className="size-[17px] text-[#cfcfcf]" /> Your portfolios
          {me && !me.plan.upload && <Lock className="ml-auto size-3.5 text-[#777]" aria-label="Paid plans" />}
        </button>
        <button type="button" className={nav} onClick={() => setShowAll((v) => !v)}>
          <History className="size-[17px] text-[#cfcfcf]" /> {showAll ? "Show fewer" : "Full history"}
        </button>
      </nav>

      <p className="mt-8 mb-2.5 ml-3 text-[10px] font-semibold tracking-[0.08em] text-[#6b6b6b]">RECENT CHATS</p>
      <div className="min-h-0 flex-1 overflow-y-auto">
        {!me && <p className="px-3 text-xs text-[#6b6b6b]">Log in to save your chats.</p>}
        {me && recent.length === 0 && <p className="px-3 text-xs text-[#6b6b6b]">No chats yet.</p>}
        {recent.map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => {
              setActiveId(c.id);
              setSide(false);
            }}
            className={`block w-full cursor-pointer rounded-lg px-3 py-2.5 text-left transition-colors hover:bg-[#1b1b1b] ${c.id === activeId ? "bg-[#1b1b1b]" : ""}`}
          >
            <span className="block truncate text-[13px] font-medium text-[#d6d6d6]">{c.title}</span>
            <span className="mt-1 block text-[11px] text-[#6b6b6b]">{fmtDate(c.at)}</span>
          </button>
        ))}
      </div>

      {/* Plan + usage */}
      <div className="mt-3 rounded-xl border border-[#2a2a2a] bg-[#151515] p-3.5">
        {me ? (
          <>
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-white">{me.plan.name}</span>
              {limit !== null ? (
                <span className="text-[#9a9a9a]">{me.usage.used}/{limit} prompts today</span>
              ) : (
                <span className="text-[#9a9a9a]">Unlimited prompts</span>
              )}
            </div>
            {limit !== null && (
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[#2a2a2a]" role="progressbar" aria-valuenow={me.usage.used} aria-valuemax={limit} aria-label="Prompts used today">
                <div className={`h-full rounded-full ${pct >= 100 ? "bg-[#f87171]" : "bg-[#3b6cf6]"}`} style={{ width: `${pct}%` }} />
              </div>
            )}
            {me.trialEndsAt && (
              <p className="mt-2 text-[11px] text-[#9a9a9a]">
                {me.trialExpired ? "Trial ended" : `Trial ends ${new Date(me.trialEndsAt).toLocaleDateString("en-US", { month: "short", day: "numeric" })}`}
              </p>
            )}
          </>
        ) : (
          <p className="text-xs text-[#9a9a9a]">Create a free account to start. 3-day trial, 5 prompts a day.</p>
        )}
        <button type="button" onClick={() => setModal(me ? "plans" : "signup")} className="mt-3 w-full cursor-pointer rounded-lg bg-[#3b6cf6] py-2 text-xs font-semibold text-white transition-colors hover:bg-[#2f5bd9]">
          {me ? "View plans" : "Sign up free"}
        </button>
      </div>

      <div className="mt-2.5 flex items-center gap-3 border-t border-[#2a2a2a] px-1 pt-3.5">
        {me ? (
          <>
            <div className="flex size-9 items-center justify-center rounded-full bg-[#3b6cf6] text-xs font-semibold text-white">{initials(me.email)}</div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13px] font-medium">{me.email}</p>
              <p className="text-[11px] text-[#9a9a9a]">{me.plan.name}</p>
            </div>
            <button type="button" aria-label="Log out" onClick={logout} className="cursor-pointer text-[#bbb] hover:text-white">
              <LogOut className="size-[18px]" />
            </button>
          </>
        ) : (
          <button type="button" onClick={() => { setAuthNote(""); setModal("login"); }} className="w-full cursor-pointer rounded-lg border border-[#333] py-2 text-sm font-medium text-white transition-colors hover:bg-[#1b1b1b]">
            Log in
          </button>
        )}
      </div>
    </aside>
  );

  const composer = (
    <div className="w-full max-w-[760px]">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void send(input);
        }}
        className="rounded-3xl border border-[#3b6cf6]/60 bg-[#202020] px-6 pt-6 pb-5 shadow-[0_0_0_4px_rgba(59,108,246,0.12),0_20px_60px_-20px_rgba(59,108,246,0.45)] transition-shadow focus-within:border-[#3b6cf6] focus-within:shadow-[0_0_0_4px_rgba(59,108,246,0.25),0_24px_70px_-20px_rgba(59,108,246,0.6)]"
      >
        <label htmlFor="prompt" className="sr-only">Ask Sabrina</label>
        <textarea
          id="prompt"
          ref={taRef}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              void send(input);
            }
          }}
          placeholder="Ask Sabrina anything about the Secondary Markets for Private Capital Funds."
          className="h-24 w-full resize-none bg-transparent text-[17px] leading-relaxed text-white outline-none placeholder:text-[#9a9a9a]"
        />
        <div className="mt-3 flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              if (!me) return setModal("signup");
              if (!me.plan.upload) return setModal("plans");
              fileRef.current?.click();
            }}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#3a3a3a] bg-[#262626] px-4 py-2 text-[13px] font-medium text-[#eee] transition-colors hover:bg-[#2e2e2e]"
          >
            Upload {me && !me.plan.upload ? <Lock className="size-3.5" aria-label="Paid plans" /> : <Paperclip className="size-3.5" aria-hidden />}
          </button>
          <input
            ref={fileRef}
            type="file"
            accept={UPLOAD_ACCEPT}
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0] ?? null;
              e.target.value = "";
              if (f && f.size > 10 * 1024 * 1024) return flash("This file is larger than the 10 MB limit.");
              setFile(f);
            }}
          />
          {file && (
            <span className="inline-flex min-w-0 items-center gap-1.5 rounded-full border border-[#3b6cf6]/50 bg-[#1f2a52] py-1.5 pr-2 pl-3 text-[12.5px] text-[#dbe4ff]">
              <Paperclip className="size-3.5 shrink-0" aria-hidden />
              <span className="max-w-[180px] truncate">{file.name}</span>
              <button type="button" aria-label={`Remove ${file.name}`} onClick={() => setFile(null)} className="cursor-pointer rounded-full p-0.5 hover:bg-white/10">
                <X className="size-3.5" />
              </button>
            </span>
          )}
          <button
            type="submit"
            disabled={!input.trim() || busy}
            className="ml-auto inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#3b6cf6] bg-[#3b6cf6] px-5 py-2 text-[13px] font-semibold text-white transition-colors enabled:hover:bg-[#2f5bd9] disabled:cursor-default disabled:border-[#2c2c2c] disabled:bg-[#262626] disabled:text-[#777]"
          >
            {busy ? "Thinking" : "Submit"} <ArrowUp className="size-3.5" aria-hidden />
          </button>
        </div>
      </form>
      {notice && (
        <p role="alert" className="mt-3 rounded-xl border border-[#4a2323] bg-[#2a1414] px-4 py-2.5 text-sm text-[#fca5a5]">{notice}</p>
      )}
    </div>
  );

  return (
    <div className="flex h-dvh bg-[#111] font-sans text-white">
      <div className="hidden lg:block">{sidebar}</div>
      {side && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          {sidebar}
          <button type="button" aria-label="Close menu" className="flex-1 cursor-default bg-black/60" onClick={() => setSide(false)} />
        </div>
      )}

      <main className="flex min-w-0 flex-1 flex-col">
        <div className="flex items-center gap-3 px-5 py-4 text-[15px] font-semibold sm:px-8">
          <button type="button" aria-label="Open menu" onClick={() => setSide(true)} className="cursor-pointer lg:hidden">
            <Menu className="size-5" />
          </button>
          Sabrina AI Dashboard
          {me === null && (
            <button
              type="button"
              onClick={() => {
                setAuthNote("");
                setModal("login");
              }}
              className="ml-auto inline-flex cursor-pointer items-center rounded-full border border-[#3a3a3a] bg-[#1a1a1a] px-4 py-1.5 text-[12.5px] font-medium text-[#e6e6e6] transition-colors hover:bg-[#242424]"
            >
              Log in
            </button>
          )}
          {!empty && (
            <button
              type="button"
              onClick={() => void exportChat()}
              disabled={busy || exporting}
              title="Download this chat as a Word document"
              className="ml-auto inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#3a3a3a] bg-[#1a1a1a] px-3.5 py-1.5 text-[12.5px] font-medium text-[#e6e6e6] transition-colors hover:bg-[#242424] disabled:cursor-default disabled:opacity-50"
            >
              <FileDown className="size-3.5" aria-hidden /> {exporting ? "Exporting…" : "Export"}
            </button>
          )}
        </div>

        {empty ? (
          <div className="flex flex-1 flex-col items-center justify-center overflow-y-auto px-5 pt-4 pb-8">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/brand/sabrina-symbol-white.png" alt="Sabrina" className="mb-5 h-16 w-auto sm:h-[72px]" />
            <h1 className="mb-10 text-center font-sans text-[26px] font-semibold sm:text-[34px]">Where should we start today?</h1>

            <section aria-label="Quick start" className="mb-6 grid w-full max-w-[720px] gap-3 sm:grid-cols-2">
              {CARDS.map(({ title, blurb, prompt, Icon, tone }) => (
                <button
                  key={title}
                  type="button"
                  onClick={() => fillPrompt(prompt)}
                  className="cursor-pointer rounded-[14px] border border-[#2a2a2a] bg-[#1a1a1a] p-4 text-left transition-all hover:-translate-y-px hover:border-[#3d3d3d] hover:bg-[#1e1e1e] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3b6cf6]"
                >
                  <span className={`mb-3.5 flex size-10 items-center justify-center rounded-[10px] ${tone}`}>
                    <Icon className="size-5" aria-hidden />
                  </span>
                  <span className="mb-1.5 block text-sm font-semibold">{title}</span>
                  <span className="block text-[12.5px] leading-normal text-[#9a9a9a]">{blurb}</span>
                </button>
              ))}
            </section>

            {composer}

            <div className="mt-6 flex flex-wrap justify-center gap-3">
              {CHIPS.map((c) => (
                <button key={c} type="button" onClick={() => fillPrompt(c)} className="cursor-pointer rounded-full border border-[#2c2c2c] bg-[#141414] px-4 py-2 text-[12.5px] font-medium transition-colors hover:bg-[#1c1c1c]">
                  {c}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <>
            <div className="flex-1 overflow-y-auto px-5 sm:px-8">
              <div className="mx-auto max-w-[720px] space-y-6 py-6">
                {active!.messages.map((m, i) =>
                  m.role === "user" ? (
                    <div key={i} className="flex flex-col items-end gap-1.5">
                      {(() => {
                        const { fileName, text } = splitAttachment(m.content);
                        return (
                          <>
                            {fileName && (
                              <span className="inline-flex max-w-[85%] items-center gap-1.5 rounded-full border border-[#2c2c2c] bg-[#1a1a1a] px-3 py-1.5 text-[12.5px] text-[#cfcfcf]">
                                <Paperclip className="size-3.5 shrink-0" aria-hidden />
                                <span className="truncate">{fileName}</span>
                              </span>
                            )}
                            <p className="max-w-[85%] rounded-2xl rounded-br-md bg-[#1f2a52] px-4 py-3 text-[15px] leading-relaxed whitespace-pre-wrap">{text}</p>
                          </>
                        );
                      })()}
                    </div>
                  ) : (
                    (() => {
                      const { text, followUps } = prepareAnswer(m.content);
                      const isLast = i === active!.messages.length - 1;
                      return (
                        <div key={i} className="flex gap-3">
                          <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full bg-[#3b6cf6] font-serif text-sm">S</span>
                          <div className="min-w-0 flex-1 text-[15px] leading-relaxed text-[#e6e6e6]">
                            {text ? <Markdownish text={text} /> : <span className="text-[#777]">Thinking…</span>}
                            {/* Suggested next questions, as buttons under the latest answer (FundsXP behaviour). */}
                            {isLast && !busy && followUps.length > 0 && (
                              <div className="mt-4 flex flex-wrap gap-2">
                                {followUps.map((q) => (
                                  <button
                                    key={q}
                                    type="button"
                                    onClick={() => void send(q)}
                                    className="cursor-pointer rounded-full border border-[#2c2c2c] bg-[#141414] px-3.5 py-1.5 text-left text-[13px] text-[#dbe4ff] transition-colors hover:border-[#3b6cf6]/60 hover:bg-[#1c1c1c]"
                                  >
                                    {q}
                                  </button>
                                ))}
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })()
                  ),
                )}
                <div ref={endRef} />
              </div>
            </div>
            <div className="flex justify-center px-5 pb-4 sm:px-8">{composer}</div>
          </>
        )}

        {/* Footer: About section holds access to the landing page */}
        <footer className="border-t border-[#1d1d1d] px-5 py-4 text-[11px] text-[#6b6b6b] sm:px-8">
          <div className="mx-auto flex max-w-[720px] flex-col items-center justify-between gap-3 sm:flex-row">
            <p>Encrypted and Protected E2E · Illustrative. Not investment advice.</p>
            <nav aria-label="Footer" className="flex flex-wrap items-center gap-x-5 gap-y-1">
              <span className="font-semibold tracking-wider text-[#8a8a8a] uppercase">About</span>
              <Link href="/" className="transition-colors hover:text-white">Landing page</Link>
              <Link href="/pricing" className="transition-colors hover:text-white">Pricing</Link>
              <Link href="/disclaimer" className="transition-colors hover:text-white">Disclaimer</Link>
              <Link href="/privacy" className="transition-colors hover:text-white">Privacy</Link>
              <Link href="/terms" className="transition-colors hover:text-white">Terms</Link>
            </nav>
          </div>
        </footer>
      </main>

      {toast && (
        <div role="status" className="fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-full border border-[#333] bg-[#1a1a1a] px-5 py-2.5 text-sm shadow-xl">
          {toast}
        </div>
      )}

      {(modal === "signup" || modal === "login") && (
        <AuthModal
          initial={modal}
          note={authNote}
          hasPending={typeof window !== "undefined" && !!sessionStorage.getItem(PENDING)}
          onClose={() => setModal(null)}
          onLoggedIn={afterLogin}
        />
      )}
      {modal === "portfolios" && (
        <PortfoliosModal
          onClose={() => setModal(null)}
          onUse={(f) => {
            setFile(f);
            setModal(null);
            flash(`${f.name} is attached. Ask Sabrina about it.`);
            taRef.current?.focus();
          }}
        />
      )}
      {modal === "plans" && <PlansModal me={me ?? null} notice={notice} onClose={() => setModal(null)} onSignup={() => setModal("signup")} />}
    </div>
  );
}
