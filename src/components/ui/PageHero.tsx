import type { ReactNode } from "react";
import { Container } from "./Layout";

export function PageHero({ eyebrow, title, lede, children }: { eyebrow?: string; title: ReactNode; lede?: ReactNode; children?: ReactNode }) {
  return (
    <section className="on-dark relative overflow-hidden bg-gradient-to-br from-night via-night-2 to-night-3 py-20 text-white sm:py-28">
      <div aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_80%_at_85%_0%,rgba(26,37,255,0.45),transparent_70%)]" />
      <Container>
        <div className="max-w-3xl">
          {eyebrow && <p className="eyebrow mb-5 !text-gold">{eyebrow}</p>}
          <h1 className="display !text-[clamp(2.4rem,5vw,4rem)]">{title}</h1>
          {lede && <p className="mt-6 max-w-2xl text-xl text-white/90">{lede}</p>}
          {children && <div className="mt-8 flex flex-col gap-3 sm:flex-row">{children}</div>}
        </div>
      </Container>
    </section>
  );
}

export function CtaBand({ title = "See Sabrina on your own portfolio.", children }: { title?: string; children: ReactNode }) {
  return (
    <section className="on-dark relative overflow-hidden bg-gradient-to-br from-night via-night-2 to-night-3 py-20 text-night-ink sm:py-24">
      <Container className="flex flex-col items-start justify-between gap-8 lg:flex-row lg:items-center">
        <h2 className="h2 max-w-2xl">{title}</h2>
        <div className="flex flex-col gap-3 sm:flex-row">{children}</div>
      </Container>
    </section>
  );
}
