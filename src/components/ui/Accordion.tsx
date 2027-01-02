"use client";

import { Plus } from "lucide-react";
import type { ReactNode } from "react";

export function Accordion({ items, onOpen }: { items: { q: string; a: ReactNode }[]; onOpen?: (q: string) => void }) {
  return (
    <div className="divide-y divide-line border-y border-line">
      {items.map((it) => (
        <details
          key={it.q}
          className="group"
          onToggle={(e) => {
            if ((e.currentTarget as HTMLDetailsElement).open) onOpen?.(it.q);
          }}
        >
          <summary className="flex cursor-pointer items-center justify-between gap-6 py-5 text-left text-[1.05rem] font-medium text-ink hover:text-accent">
            {it.q}
            <Plus className="size-5 shrink-0 text-ink-3 transition-transform duration-200 group-open:rotate-45" aria-hidden />
          </summary>
          <div className="max-w-3xl pb-6 text-ink-2">{it.a}</div>
        </details>
      ))}
    </div>
  );
}
