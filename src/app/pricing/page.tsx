import type { Metadata } from "next";
import { PageHero, CtaBand } from "@/components/ui/PageHero";
import { Container, Section, SectionHead, Flag } from "@/components/ui/Layout";
import { CompareTable, FeeCalculator, TierCards } from "@/components/pricing/PricingClient";
import { Accordion } from "@/components/ui/Accordion";
import { RequestAccessButton } from "@/components/forms/RequestAccessProvider";
import { Button } from "@/components/ui/Button";
import { JsonLd } from "@/components/seo/JsonLd";
import { GLOSSARY, OLD_WAY } from "@/content/pricing";
import { FACTS } from "@/content/site";

export const metadata: Metadata = {
  title: "Pricing",
  description: "Simple pricing for Sabrina: a free trial, per-user Standard, and AUM-based Pro and Enterprise plans. Estimate your annual cost in seconds.",
  alternates: { canonical: "/pricing" },
};

const FAQ = [
  { q: "How is the Pro and Enterprise fee calculated?", a: "A flat annual rate in basis points on the assets you analyze with Sabrina. For example, 2 bps a year on $500mm is $100,000." },
  { q: "What happens if my AUM crosses a threshold?", a: "Your plan moves to the next band at renewal. We will tell you before it does." },
  { q: "What is the expert team add-on?", a: "Access to Sabrina’s team of specialists who help structure and review strategies. It adds 0.50 bps a year on Pro and 0.25 bps on Enterprise." },
  { q: "How long does setup take?", a: `${FACTS.setupTime}.` },
  { q: "What does the free trial include?", a: `${FACTS.trialDays} days, 1 user, conversational strategies only. Document upload and routing are not included.` },
];

export default function PricingPage() {
  return (
    <>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "FAQPage",
          mainEntity: FAQ.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
        }}
      />
      <PageHero eyebrow="Pricing" title="Sabrina AI Memberships" lede="Start with a free trial. Pay per user while you are small, then by assets under management as you grow.">
        <RequestAccessButton source="pricing-hero" size="lg">Request Access</RequestAccessButton>
      </PageHero>

      <Section className="!pt-4">
        <Container>
          <TierCards />
          <p className="mt-5 text-sm text-ink-3">
            Tier entitlements to be confirmed. <Flag>TODO: confirm</Flag>
          </p>
        </Container>
      </Section>

      <Section tone="alt">
        <Container>
          <SectionHead eyebrow="Fee calculator" title="What would Sabrina cost you?" lede="Move the slider or enter your AUM. We will recommend a plan and estimate the annual cost." />
          <div className="mt-12">
            <FeeCalculator />
          </div>
        </Container>
      </Section>

      <Section>
        <Container>
          <SectionHead eyebrow="Plans in detail" title="Every feature, side by side." />
          <div className="mt-10">
            <CompareTable />
          </div>
          <div className="mt-10 rounded-2xl border border-line bg-card p-6">
            <p className="font-medium">Add-on: expert team</p>
            <p className="mt-1 text-ink-2">+0.50 bps per year on Pro. +0.25 bps per year on Enterprise.</p>
          </div>
        </Container>
      </Section>

      <Section tone="alt">
        <Container>
          <div className="grid gap-12 lg:grid-cols-[1fr_1.7fr]">
            <SectionHead eyebrow="Terms explained" title="Plain-English definitions." />
            <Accordion items={GLOSSARY.map((g) => ({ q: g.term, a: g.body }))} />
          </div>
        </Container>
      </Section>

      <Section>
        <Container>
          <SectionHead eyebrow="Compared" title="Competitive Highlights" />
          <div className="mt-10 overflow-x-auto rounded-2xl border border-line bg-card">
            <table className="w-full min-w-[720px] border-collapse text-left">
              <caption className="sr-only">Sabrina compared with alternatives</caption>
              <thead>
                <tr className="border-b border-line">
                  <th scope="col" className="px-5 py-4" />
                  {OLD_WAY.columns.map((c, i) => <th key={c} scope="col" className={`px-5 py-4 text-sm font-medium ${i === 0 ? "bg-accent-soft text-accent" : "text-ink-3"}`}>{c}</th>)}
                </tr>
              </thead>
              <tbody>
                {OLD_WAY.rows.map((r) => (
                  <tr key={r.label} className="border-b border-line last:border-0">
                    <th scope="row" className="px-5 py-4 text-sm font-medium">{r.label}</th>
                    {r.values.map((v, i) => <td key={i} className={`px-5 py-4 text-[0.95rem] ${i === 0 ? "bg-accent-soft/60 font-medium" : "text-ink-2"}`}>{v}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-4 max-w-4xl text-[0.78rem] text-ink-3">* {OLD_WAY.footnote}</p>
        </Container>
      </Section>

      <Section tone="alt">
        <Container>
          <div className="grid gap-12 lg:grid-cols-[1fr_1.7fr]">
            <SectionHead eyebrow="Pricing FAQ" title="Common questions." />
            <Accordion items={FAQ} />
          </div>
        </Container>
      </Section>

      <CtaBand title="Not sure which plan fits? Talk to us.">
        <RequestAccessButton source="pricing-talk" variant="light" size="lg">Book a demo</RequestAccessButton>
        <Button href="/contact" variant="secondary" size="lg" className="!border-night-line !bg-transparent !text-night-ink hover:!bg-night-2">Contact us</Button>
      </CtaBand>
    </>
  );
}
