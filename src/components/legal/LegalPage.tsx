import Link from "next/link";
import type { ReactNode } from "react";
import { Container, Section } from "@/components/ui/Layout";
import { PageHero } from "@/components/ui/PageHero";
import type { Block } from "@/content/legal";

const PAGES = [
  { label: "Disclaimer", href: "/disclaimer" },
  { label: "Terms of Service", href: "/terms" },
  { label: "Privacy Policy", href: "/privacy" },
];

/** Highlights unfinished [bracketed] drafting notes and links email addresses. */
function rich(s: string): ReactNode[] {
  return s.split(/(\[[^\]]+\]|info@sabrinai\.com)/g).map((p, i) => {
    if (p.startsWith("[")) return <mark key={i} className="rounded bg-amber/30 px-1 text-ink">{p}</mark>;
    if (p === "info@sabrinai.com") return <a key={i} href={`mailto:${p}`}>{p}</a>;
    return p;
  });
}

export function LegalPage({ title, current, updated, blocks }: { title: string; current: string; updated?: string; blocks: Block[] }) {
  return (
    <>
      <PageHero eyebrow="Legal" title={title} lede={updated ? `Last Updated: ${updated}` : "Sabrina Technologies, LLC"} />
      <Section className="!py-14 sm:!py-20">
        <Container narrow>
          <nav aria-label="Legal pages" className="mb-10 flex flex-wrap gap-2">
            {PAGES.map((p) => (
              <Link
                key={p.href}
                href={p.href}
                aria-current={p.href === current ? "page" : undefined}
                className={`rounded-full border px-4 py-2 text-sm font-semibold transition-colors ${
                  p.href === current ? "border-accent bg-accent text-white" : "border-line-2 bg-card text-ink-2 hover:border-accent hover:text-accent"
                }`}
              >
                {p.label}
              </Link>
            ))}
          </nav>
          <div className="prose-sabrina !max-w-none">
            {blocks.map((b, i) => {
              if (b.t === "h2") return <h2 key={i}>{b.x}</h2>;
              if (b.t === "h3") return <h3 key={i}>{rich(b.x)}</h3>;
              const body = (
                <>
                  {b.b && <strong className="font-bold text-ink">{b.b} </strong>}
                  {rich(b.x)}
                </>
              );
              if (b.t === "p") return <p key={i}>{body}</p>;
              return (
                <div key={i} className={`my-3 flex gap-3 ${b.d ? "pl-8" : ""}`}>
                  <span aria-hidden={b.m === "•"} className="w-6 shrink-0 font-semibold text-ink">{b.m}</span>
                  <div>{body}</div>
                </div>
              );
            })}
          </div>
        </Container>
      </Section>
    </>
  );
}
