import type { ReactNode } from "react";

export function Container({ children, className = "", narrow = false }: { children: ReactNode; className?: string; narrow?: boolean }) {
  return <div className={`relative z-10 mx-auto w-full px-4 sm:px-6 lg:px-8 ${narrow ? "max-w-[880px]" : "max-w-[1200px]"} ${className}`}>{children}</div>;
}

export function Section({
  children,
  className = "",
  id,
  tone = "paper",
}: {
  children: ReactNode;
  className?: string;
  id?: string;
  tone?: "paper" | "alt" | "night";
}) {
  const tones = {
    paper: "",
    alt: "bg-paper-2",
    night: "on-dark bg-gradient-to-br from-night via-night-2 to-night-3 text-night-ink",
  };
  return (
    <section id={id} className={`relative overflow-hidden py-20 sm:py-28 ${tones[tone]} ${className}`}>
      {children}
    </section>
  );
}

export function SectionHead({
  eyebrow,
  title,
  lede,
  align = "left",
  dark = false,
}: {
  eyebrow?: string;
  title: ReactNode;
  lede?: ReactNode;
  align?: "left" | "center";
  dark?: boolean;
}) {
  return (
    <div className={`${align === "center" ? "mx-auto text-center" : ""} max-w-3xl`}>
      {eyebrow && <p className={`eyebrow mb-4 ${dark ? "!text-gold" : ""}`}>{eyebrow}</p>}
      <h2 className="h2">{title}</h2>
      {lede && <p className={`lede mt-5 ${dark ? "!text-night-mute" : ""} ${align === "center" ? "mx-auto" : ""} max-w-2xl`}>{lede}</p>}
    </div>
  );
}

/** Marks unverified content. Hidden in production when NEXT_PUBLIC_HIDE_PLACEHOLDERS=1. */
export function Flag({ children = "Placeholder" }: { children?: ReactNode }) {
  if (process.env.NEXT_PUBLIC_HIDE_PLACEHOLDERS === "1") return null;
  return (
    <span className="ml-2 inline-flex items-center rounded-full border border-dashed border-gold/70 bg-gold/10 px-2 py-0.5 align-middle font-mono text-[0.62rem] tracking-wide text-amber uppercase">
      {children}
    </span>
  );
}
