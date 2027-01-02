"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { X } from "lucide-react";
import { LeadForm } from "./LeadForm";
import { track } from "@/lib/analytics";

const Ctx = createContext<{ open: (source?: string) => void }>({ open: () => {} });
export const useRequestAccess = () => useContext(Ctx);

export function RequestAccessProvider({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [source, setSource] = useState("modal");

  const open = useCallback((src = "modal") => {
    setSource(src);
    setIsOpen(true);
    track("cta_click", { cta: "request_access", source: src });
  }, []);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (isOpen && !d.open) d.showModal();
    if (!isOpen && d.open) d.close();
    document.documentElement.style.overflow = isOpen ? "hidden" : "";
    return () => {
      document.documentElement.style.overflow = "";
    };
  }, [isOpen]);

  return (
    <Ctx.Provider value={{ open }}>
      {children}
      <dialog
        ref={ref}
        aria-labelledby="ra-title"
        onClose={() => setIsOpen(false)}
        onClick={(e) => {
          if (e.target === ref.current) setIsOpen(false);
        }}
        className="m-auto w-[calc(100%-2rem)] max-w-[560px] rounded-xl border border-line bg-card p-0 text-ink shadow-2xl"
      >
        {isOpen && (
          <div className="p-6 sm:p-8">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 id="ra-title" className="h3 !text-[1.9rem]">Request Access</h2>
                <p className="mt-2 text-ink-2">Tell us a little about your firm. For institutional investors, private funds and secondary advisors.</p>
              </div>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                aria-label="Close"
                className="-mr-2 -mt-2 inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full text-ink-2 transition-colors hover:bg-ink/5"
              >
                <X className="size-5" />
              </button>
            </div>
            <div className="mt-6">
              <LeadForm source={source} variant="compact" />
            </div>
          </div>
        )}
      </dialog>
    </Ctx.Provider>
  );
}

/** Button that opens the Request Access modal. */
export function RequestAccessButton({
  source,
  children = "Request Access",
  className = "",
  variant = "primary",
  size = "md",
}: {
  source: string;
  children?: ReactNode;
  className?: string;
  variant?: "primary" | "secondary" | "light" | "gold";
  size?: "md" | "lg";
}) {
  const { open } = useRequestAccess();
  const sizes = { md: "h-11 px-5 text-[0.95rem]", lg: "h-14 px-8 text-lg" };
  const variants = {
    primary: "bg-accent text-white shadow-[0_8px_25px_-8px_rgba(39,72,245,0.45)] hover:bg-accent-hover",
    gold: "bg-gold text-paper hover:bg-gold-hover",
    secondary: "border border-line-2 bg-card text-ink hover:border-accent hover:text-accent",
    light: "bg-white text-night hover:bg-night-ink",
  };
  return (
    <button
      type="button"
      onClick={() => open(source)}
      className={`inline-flex cursor-pointer items-center justify-center gap-2 rounded-full font-semibold whitespace-nowrap transition-colors duration-200 ${sizes[size]} ${variants[variant]} ${className}`}
    >
      {children}
    </button>
  );
}
