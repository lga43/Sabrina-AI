"use client";

import { useCallback, useEffect, useState } from "react";
import { Download, FileSpreadsheet, MessageSquarePlus, Trash2, X } from "lucide-react";

export type SavedPortfolio = {
  id: string;
  name: string;
  file_name: string;
  mime_type: string | null;
  size_bytes: number;
  fund_count: number;
  total_nav: number | null;
  ai_reason: string | null;
  created_at: string;
};

const money = (n: number) => (n >= 1e9 ? `$${(n / 1e9).toFixed(2)}B` : n >= 1e6 ? `$${(n / 1e6).toFixed(1)}M` : `$${Math.round(n).toLocaleString("en-US")}`);
const kb = (b: number) => (b >= 1024 * 1024 ? `${(b / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);
const day = (iso: string) => new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });

async function linkFor(id: string): Promise<{ url: string; fileName: string }> {
  const r = await fetch(`/api/portfolios/${id}`, { cache: "no-store" });
  const j = (await r.json().catch(() => ({}))) as { url?: string; fileName?: string; error?: string };
  if (!r.ok || !j.url) throw new Error(j.error ?? "The file could not be opened.");
  return { url: j.url, fileName: j.fileName ?? "portfolio" };
}

export function PortfoliosModal({ onClose, onUse }: { onClose: () => void; onUse: (file: File) => void }) {
  const [items, setItems] = useState<SavedPortfolio[] | null>(null);
  const [error, setError] = useState("");
  const [off, setOff] = useState(false);
  const [working, setWorking] = useState<string | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  const load = useCallback(async () => {
    setError("");
    try {
      const r = await fetch("/api/portfolios", { cache: "no-store" });
      const j = (await r.json().catch(() => ({}))) as { portfolios?: SavedPortfolio[]; error?: string; code?: string };
      if (j.code === "storage_off") return setOff(true);
      if (!r.ok) throw new Error(j.error ?? "Your portfolios could not be loaded.");
      setItems(j.portfolios ?? []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Your portfolios could not be loaded.");
      setItems([]);
    }
  }, []);

  useEffect(() => {
    // Fetch on open; load() only sets state once the response arrives.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  const run = async (id: string, task: () => Promise<void>) => {
    setWorking(id);
    setError("");
    try {
      await task();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong. Please try again.");
    } finally {
      setWorking(null);
    }
  };

  const download = (p: SavedPortfolio) =>
    run(p.id, async () => {
      const { url } = await linkFor(p.id);
      window.location.assign(url); // signed link with a download filename; the page stays
    });

  const use = (p: SavedPortfolio) =>
    run(p.id, async () => {
      const { url, fileName } = await linkFor(p.id);
      const r = await fetch(url);
      if (!r.ok) throw new Error("The file could not be opened.");
      const blob = await r.blob();
      onUse(new File([blob], fileName, { type: p.mime_type || blob.type }));
    });

  const remove = (p: SavedPortfolio) =>
    run(p.id, async () => {
      const r = await fetch(`/api/portfolios/${p.id}`, { method: "DELETE" });
      if (!r.ok) {
        const j = (await r.json().catch(() => ({}))) as { error?: string };
        throw new Error(j.error ?? "The portfolio could not be deleted.");
      }
      setConfirmId(null);
      setItems((list) => (list ?? []).filter((x) => x.id !== p.id));
    });

  const btn = "inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#333] px-3 py-1.5 text-[12.5px] font-medium text-[#e6e6e6] transition-colors hover:bg-[#242424] disabled:cursor-default disabled:opacity-50";

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/70 p-4 backdrop-blur-sm sm:items-center" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-labelledby="portfolios-title" className="relative my-6 w-full max-w-[720px] rounded-2xl border border-[#2a2a2a] bg-[#1a1a1a] p-6 shadow-2xl sm:p-8">
        <button type="button" aria-label="Close" onClick={onClose} className="absolute top-4 right-4 cursor-pointer rounded-full p-1.5 text-[#999] hover:text-white">
          <X className="size-5" />
        </button>
        <h2 id="portfolios-title" className="font-serif text-3xl">Your portfolios</h2>
        <p className="mt-1.5 text-sm text-[#9a9a9a]">When you upload a file in chat, Sabrina checks whether it is a portfolio and saves it here.</p>

        {error && <p role="alert" className="mt-4 rounded-lg border border-[#4a2323] bg-[#2a1414] px-4 py-2.5 text-sm text-[#fca5a5]">{error}</p>}

        <div className="mt-6">
          {off ? (
            <p className="rounded-xl border border-[#2a2a2a] bg-[#151515] px-4 py-6 text-center text-sm text-[#9a9a9a]">Portfolio storage is not set up yet.</p>
          ) : items === null ? (
            <p className="py-8 text-center text-sm text-[#777]">Loading…</p>
          ) : items.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#333] px-4 py-10 text-center">
              <FileSpreadsheet className="mx-auto size-8 text-[#555]" aria-hidden />
              <p className="mt-3 text-sm text-[#cfcfcf]">No portfolios yet</p>
              <p className="mt-1 text-xs text-[#8a8a8a]">Upload a portfolio file (Excel, CSV, Word or PDF) in chat.</p>
            </div>
          ) : (
            <ul className="space-y-3">
              {items.map((p) => (
                <li key={p.id} className="rounded-xl border border-[#2a2a2a] bg-[#151515] p-4">
                  <div className="flex items-start gap-3">
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-[10px] bg-[#14284d] text-[#60a5fa]">
                      <FileSpreadsheet className="size-5" aria-hidden />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-white">{p.name}</p>
                      <p className="mt-0.5 truncate text-xs text-[#8a8a8a]">
                        {p.file_name} · {kb(p.size_bytes)} · {day(p.created_at)}
                      </p>
                      <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-[#cfcfcf]">
                        {p.fund_count > 0 && <span>{p.fund_count} fund{p.fund_count === 1 ? "" : "s"}</span>}
                        {p.total_nav ? <span>NAV {money(Number(p.total_nav))}</span> : null}
                      </p>
                      {p.ai_reason && <p className="mt-1.5 text-xs text-[#8a8a8a]">{p.ai_reason}</p>}
                    </div>
                  </div>
                  <div className="mt-3 flex flex-wrap items-center gap-2 pl-[52px]">
                    <button type="button" className={btn} disabled={working === p.id} onClick={() => void use(p)}>
                      <MessageSquarePlus className="size-3.5" aria-hidden /> Use in chat
                    </button>
                    <button type="button" className={btn} disabled={working === p.id} onClick={() => void download(p)}>
                      <Download className="size-3.5" aria-hidden /> Download
                    </button>
                    {confirmId === p.id ? (
                      <span className="ml-auto flex items-center gap-2 text-xs text-[#fca5a5]">
                        Delete for good?
                        <button type="button" className={`${btn} border-[#5a2a2a] text-[#fca5a5]`} disabled={working === p.id} onClick={() => void remove(p)}>
                          Delete
                        </button>
                        <button type="button" className={btn} onClick={() => setConfirmId(null)}>
                          Cancel
                        </button>
                      </span>
                    ) : (
                      <button type="button" aria-label={`Delete ${p.name}`} className={`${btn} ml-auto`} disabled={working === p.id} onClick={() => setConfirmId(p.id)}>
                        <Trash2 className="size-3.5" aria-hidden />
                      </button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
