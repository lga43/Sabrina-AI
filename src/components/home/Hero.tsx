import Link from "next/link";
import { ArrowRight, ArrowUp } from "lucide-react";
import { HERO } from "@/content/home";
import { MEDIA } from "@/content/media";
import { Container } from "@/components/ui/Layout";
import { RequestAccessButton } from "@/components/forms/RequestAccessProvider";
import { Button } from "@/components/ui/Button";

const STATS = [
  { v: "100x", l: "faster than manual analysis" },
  { v: "10%", l: "of the cost" },
  { v: "24/7", l: "access worldwide" },
];

export function Hero() {
  return (
    <section className="grid-glow relative overflow-hidden pt-16 pb-20 sm:pt-24 sm:pb-28">
      <Container>
        <div className="mx-auto max-w-4xl text-center">
          <p className="fade-up inline-flex items-center gap-2 rounded-full border border-line-2 bg-card/70 px-4 py-1.5 text-xs font-bold tracking-[0.14em] text-accent-bright uppercase backdrop-blur">
            <span className="size-1.5 rounded-full bg-gold" aria-hidden /> Vertical AI for private markets
          </p>
          <h1 className="display text-gradient fade-up mt-7 pb-1 !text-[clamp(2.4rem,5.8vw,4.8rem)]">{HERO.title}</h1>
          <p className="fade-up mx-auto mt-6 max-w-2xl text-lg leading-relaxed text-ink-2">{HERO.sub}</p>
          <div className="fade-up mt-9 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <RequestAccessButton source="hero" size="lg" className="w-full sm:w-auto">
              Request Access
            </RequestAccessButton>
            <Button href="#demo" variant="secondary" size="lg" className="w-full sm:w-auto">
              See It in Action <ArrowRight className="size-5" aria-hidden />
            </Button>
          </div>

          {/* Entry point to the chat dashboard */}
          <Link
            href="/chat"
            className="fade-up group mx-auto mt-10 flex max-w-2xl items-center gap-3 rounded-2xl border border-accent/60 bg-card/80 py-3 pr-3 pl-5 text-left shadow-[0_0_0_4px_rgba(74,114,245,0.12),0_24px_70px_-24px_rgba(74,114,245,0.7)] backdrop-blur transition-colors hover:border-accent"
          >
            <span className="flex-1 text-[0.95rem] text-ink-3 group-hover:text-ink-2">Ask Sabrina anything about the Secondary Markets for Private Capital Funds</span>
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-accent text-white">
              <ArrowUp className="size-5" aria-hidden />
            </span>
          </Link>
        </div>

        <div className="relative mx-auto mt-16 max-w-[1080px]">
          <div aria-hidden className="absolute -inset-6 -z-10 rounded-[3rem] bg-gradient-to-r from-accent/30 via-transparent to-gold/25 blur-3xl" />
          <div className="overflow-hidden rounded-3xl border border-line-2 bg-card p-2 shadow-[var(--shadow-frame)]">
            <div className="relative aspect-[16/9] overflow-hidden rounded-2xl sm:aspect-[21/9]">
              <video className="absolute inset-0 h-full w-full object-cover" autoPlay muted loop playsInline preload="metadata" poster={MEDIA.heroPoster} aria-hidden>
                <source src={MEDIA.heroVideoSmall} type="video/mp4" media="(max-width: 900px)" />
                <source src={MEDIA.heroVideo} type="video/mp4" />
              </video>
              <div aria-hidden className="absolute inset-0 bg-gradient-to-t from-paper/85 via-paper/25 to-accent/20" />
            </div>
            <dl className="grid grid-cols-3 divide-x divide-line">
              {STATS.map((s) => (
                <div key={s.v} className="px-3 py-5 text-center">
                  <dt className="font-serif text-3xl font-semibold text-ink sm:text-4xl">{s.v}</dt>
                  <dd className="mt-1 text-xs text-ink-3 sm:text-sm">{s.l}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      </Container>
    </section>
  );
}
