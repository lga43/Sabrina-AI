import { ArrowRight, Eye, Gauge, Layers, ScanText, Send, ShieldCheck, Workflow } from "lucide-react";
import { Container, Section, SectionHead } from "@/components/ui/Layout";
import { Reveal } from "@/components/ui/Reveal";
import { LeadForm } from "@/components/forms/LeadForm";
import { Button } from "@/components/ui/Button";
import { ADVANTAGE, CAPABILITIES, PERSONAS, SOLUTION } from "@/content/home";
import { OLD_WAY } from "@/content/pricing";
import { MEDIA } from "@/content/media";
import { ChatDemo } from "@/components/demo/ChatDemo";

/* Solution intro + three advantage cards (fundsxp-style icon tiles) */
export function SolutionBlock() {
  const tiles = [
    { Icon: Gauge, cls: "bg-accent text-white" },
    { Icon: ShieldCheck, cls: "bg-paper-2 text-ink" },
    { Icon: Workflow, cls: "bg-gold text-white" },
  ];
  return (
    <Section id="solution">
      <Container>
        <Reveal>
          <p className="eyebrow mb-4">{SOLUTION.title}</p>
          <h2 className="h2 max-w-4xl">{SOLUTION.lead}</h2>
          <p className="mt-5 max-w-3xl text-xl text-ink-2">{SOLUTION.body}</p>
        </Reveal>
        <p className="eyebrow mt-16 mb-6 !text-ink-3">The &ldquo;Sabrina Advantage&rdquo;</p>
        <div className="grid gap-6 md:grid-cols-3">
          {ADVANTAGE.map((a, i) => {
            const { Icon, cls } = tiles[i];
            return (
              <Reveal key={a.title} delay={i * 0.08} className="rounded-3xl border border-line bg-card p-8 text-center shadow-[var(--shadow-card)]">
                <span className={`mx-auto flex size-16 items-center justify-center rounded-full ${cls}`}>
                  <Icon className="size-7" aria-hidden />
                </span>
                <h3 className="h3 mt-6">{a.title}</h3>
                <p className="mt-3 text-ink-2">{a.body}</p>
              </Reveal>
            );
          })}
        </div>
      </Container>
    </Section>
  );
}

/* Capabilities: problem / solution, with Pexels imagery */
export function Capabilities() {
  const icons = { optimization: Layers, documents: ScanText, routing: Send, work: Eye };
  const photos = [MEDIA.team, MEDIA.talk, MEDIA.meeting, MEDIA.phone];
  return (
    <Section tone="alt">
      <Container>
        <SectionHead eyebrow="Capabilities" title="Capabilities built for private markets" />
        <div className="mt-16 space-y-20">
          {CAPABILITIES.map((c, i) => {
            const Icon = icons[c.id as keyof typeof icons];
            return (
              <Reveal key={c.id} className={`grid items-center gap-10 lg:grid-cols-2 lg:gap-16 ${i % 2 ? "lg:[&>div:first-child]:order-2" : ""}`}>
                <div className="relative aspect-[16/10] overflow-hidden rounded-3xl shadow-[var(--shadow-frame)]">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={photos[i]} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover" />
                  <div aria-hidden className="absolute inset-0 bg-gradient-to-tr from-night/70 via-night/10 to-transparent" />
                  <span className="absolute bottom-5 left-5 flex size-14 items-center justify-center rounded-2xl bg-accent text-white">
                    <Icon className="size-6" aria-hidden />
                  </span>
                </div>
                <div>
                  <h3 className="h2 !text-[clamp(1.75rem,3vw,2.4rem)]">{c.title}</h3>
                  <p className="mt-6 text-sm font-bold tracking-wide text-gold uppercase">The Problem</p>
                  <p className="mt-1 text-lg text-ink">{c.problem}</p>
                  <p className="mt-5 text-sm font-semibold tracking-wide text-accent uppercase">The Solution</p>
                  <p className="mt-1 text-lg text-ink-2">{c.solution}</p>
                </div>
              </Reveal>
            );
          })}
        </div>
      </Container>
    </Section>
  );
}

/* See it in action: the scripted chat demo on a navy band */
export function DemoBand() {
  return (
    <Section tone="night" id="demo">
      <Container>
        <SectionHead dark eyebrow="See It in Action" title="Ask a liquidity question. Watch Sabrina work." lede="An illustrative walkthrough with sample data." />
        <div className="mx-auto mt-12 max-w-[1040px]">
          <ChatDemo />
        </div>
      </Container>
    </Section>
  );
}

/* Pricing tiers teaser */
export function PricingTeaser() {
  return (
    <Section>
      <Container>
        <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
          <SectionHead eyebrow="Pricing" title="Pricing Tiers" />
          <Button href="/pricing" variant="primary" className="self-start lg:self-auto">
            View Full Pricing <ArrowRight className="size-4" aria-hidden />
          </Button>
        </div>
        <div className="mt-12 grid gap-6 md:grid-cols-3">
          {PERSONAS.map((p, i) => (
            <Reveal key={p.id} delay={i * 0.08} className="rounded-3xl border border-line bg-card p-8 shadow-[var(--shadow-card)]">
              <h3 className="h3">{p.title}</h3>
              <p className="mt-3 text-ink-2">{p.body}</p>
            </Reveal>
          ))}
        </div>
      </Container>
    </Section>
  );
}

/* Competitive highlights (from the Sabrina pricing page) */
export function Comparison() {
  return (
    <Section tone="alt">
      <Container>
        <SectionHead eyebrow="Compared" title="Competitive Highlights" />
        <Reveal className="mt-12">
          <div className="overflow-x-auto rounded-3xl border border-line bg-card shadow-[var(--shadow-card)]">
            <table className="w-full min-w-[720px] border-collapse text-left">
              <caption className="sr-only">Sabrina AI compared with risk management software, OCIOs and secondary advisors</caption>
              <thead>
                <tr className="border-b border-line">
                  <th scope="col" className="w-[24%] px-5 py-4" />
                  {OLD_WAY.columns.map((c, i) => (
                    <th key={c} scope="col" className={`px-5 py-4 font-serif text-base font-semibold ${i === 0 ? "bg-accent text-white" : "text-ink"}`}>
                      {i === 0 && <span className="mb-1 block font-sans text-[0.65rem] tracking-widest text-white/80 uppercase">Recommended</span>}
                      {c}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {OLD_WAY.rows.map((r) => (
                  <tr key={r.label} className="border-b border-line last:border-0">
                    <th scope="row" className="px-5 py-4 text-sm font-semibold text-ink">{r.label}</th>
                    {r.values.map((v, i) => (
                      <td key={i} className={`px-5 py-4 ${i === 0 ? "bg-accent-soft font-semibold text-accent" : "text-ink-2"}`}>{v}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-4 max-w-4xl text-[0.8rem] leading-relaxed text-ink-3">{OLD_WAY.footnote}</p>
        </Reveal>
      </Container>
    </Section>
  );
}

/* Final CTA with inline form (fundsxp-style: centered heading, form card) */
export function FinalCta() {
  return (
    <Section id="request">
      <Container narrow>
        <div className="text-center">
          <h2 className="h2">Ready for the next step?</h2>
          <p className="mt-4 text-xl text-ink-2">See what Sabrina AI can do for you. Please complete the form below.</p>
        </div>
        <div className="mt-10 rounded-3xl border border-line bg-card p-6 shadow-[var(--shadow-card)] sm:p-10">
          <LeadForm source="final-cta" />
        </div>
      </Container>
    </Section>
  );
}
