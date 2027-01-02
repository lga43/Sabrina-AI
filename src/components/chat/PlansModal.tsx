"use client";

import Link from "next/link";
import { useEffect } from "react";
import { Check, X } from "lucide-react";
import { PLANS } from "@/lib/plans";
import type { Me } from "./ChatApp";

export function PlansModal({ me, notice, onClose, onSignup }: { me: Me | null; notice?: string; onClose: () => void; onSignup: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  const list = Object.values(PLANS);

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/70 p-4 backdrop-blur-sm sm:items-center" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-labelledby="plans-title" className="relative my-6 w-full max-w-[980px] rounded-2xl border border-[#2a2a2a] bg-[#1a1a1a] p-6 shadow-2xl sm:p-8">
        <button type="button" aria-label="Close" onClick={onClose} className="absolute top-4 right-4 cursor-pointer rounded-full p-1.5 text-[#999] hover:text-white">
          <X className="size-5" />
        </button>
        <h2 id="plans-title" className="font-serif text-3xl">Plans and usage</h2>
        <p className="mt-1.5 text-sm text-[#9a9a9a]">Start free for 3 days. Move to a paid plan for unlimited prompts, document upload and expert support.</p>
        {notice && <p role="status" className="mt-4 rounded-lg border border-[#4a3a14] bg-[#2a2210] px-4 py-2.5 text-sm text-[#fcd34d]">{notice}</p>}

        <div className="mt-6 grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          {list.map((p) => {
            const current = me?.plan.id === p.id;
            return (
              <div key={p.id} className={`flex flex-col rounded-xl border p-5 ${current ? "border-[#3b6cf6] bg-[#171c33]" : "border-[#2a2a2a] bg-[#151515]"}`}>
                <div className="flex items-center justify-between">
                  <p className="text-sm font-semibold">{p.name}</p>
                  {current && <span className="rounded-full bg-[#3b6cf6] px-2 py-0.5 text-[10px] font-semibold">CURRENT</span>}
                </div>
                <p className="mt-3 font-serif text-3xl">{p.price}</p>
                <p className="text-xs text-[#9a9a9a]">{p.unit}</p>
                <p className="mt-2 text-xs text-[#9a9a9a]">{p.audience}</p>
                <ul className="mt-4 flex-1 space-y-2 text-[13px] text-[#d6d6d6]">
                  {p.features.map((f) => (
                    <li key={f} className="flex gap-2">
                      <Check className="mt-0.5 size-3.5 shrink-0 text-[#60a5fa]" aria-hidden /> {f}
                    </li>
                  ))}
                </ul>
                {p.id === "trial" ? (
                  me ? (
                    <p className="mt-5 text-center text-xs text-[#7a7a7a]">{current ? "Your current plan" : "Included"}</p>
                  ) : (
                    <button type="button" onClick={onSignup} className="mt-5 h-10 cursor-pointer rounded-lg bg-[#3b6cf6] text-sm font-semibold text-white hover:bg-[#2f5bd9]">Start free</button>
                  )
                ) : (
                  <Link href="/contact" className="mt-5 inline-flex h-10 items-center justify-center rounded-lg border border-[#3a3a3a] text-sm font-semibold transition-colors hover:bg-[#222]">
                    {current ? "Manage plan" : "Contact us to upgrade"}
                  </Link>
                )}
              </div>
            );
          })}
        </div>
        <p className="mt-5 text-xs text-[#7a7a7a]">
          Basis-point plans are priced on assets under management. Payment is arranged with our team; soft dollars accepted.{" "}
          <Link href="/pricing" className="underline underline-offset-2 hover:text-white">See full pricing</Link>
        </p>
      </div>
    </div>
  );
}
