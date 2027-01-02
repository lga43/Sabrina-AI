import type { Metadata } from "next";
import { PageHero } from "@/components/ui/PageHero";
import { Container, Section, SectionHead } from "@/components/ui/Layout";
import { MEDIA } from "@/content/media";

export const metadata: Metadata = {
  title: "News Room",
  description: "Insights from Sabrina AI on financial markets, technology and the global economy.",
  alternates: { canonical: "/insights" },
};

const FEATURED = [
  { title: "Future Growth Strategies", body: "Exploring the next frontier of market expansion and technological adoption in a shifting global landscape.", img: MEDIA.team },
  { title: "Risk Mitigation 2026", body: "How AI-driven analytics are reshaping institutional risk frameworks and decision-making for secondary markets.", img: MEDIA.office },
  { title: "Liquidity Dynamics", body: "An in-depth look at emerging liquidity pools and the role of automated matching in private fund rebalancing.", img: MEDIA.meeting },
];

const THINKING = [
  { tag: "Our thinking", title: "“Affordability”: Consumer Concerns and Government Proposals" },
  { tag: "Technology", title: "Tech stocks in trouble?" },
  { tag: "Technology", title: "Is AI going to replicate human patterns?" },
  { tag: "Technology", title: "Future of SaaS with AI" },
];

export default function InsightsPage() {
  return (
    <>
      <PageHero eyebrow="2026 Outlook" title="News Room" lede="Explore the outlooks" />

      <Section>
        <Container>
          <SectionHead eyebrow="Stay informed" title="Insights from Sabrina" />
          <div className="mt-12 grid gap-6 md:grid-cols-3">
            {FEATURED.map((a) => (
              <article key={a.title} className="flex flex-col overflow-hidden rounded-3xl border border-line bg-card shadow-[var(--shadow-card)]">
                <div className="relative aspect-[16/10]">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={a.img} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover" />
                  <div aria-hidden className="absolute inset-0 bg-gradient-to-t from-night/60 to-transparent" />
                </div>
                <div className="flex flex-1 flex-col p-7">
                  <h2 className="h3">{a.title}</h2>
                  <p className="mt-3 text-ink-2">{a.body}</p>
                  <p className="mt-auto pt-6 text-sm font-semibold text-ink-3">Coming soon</p>
                </div>
              </article>
            ))}
          </div>
        </Container>
      </Section>

      <Section tone="alt">
        <Container>
          <SectionHead eyebrow="Our thinking" title="Insights on Financial Markets and the Global Economy" />
          <div className="mt-12 grid gap-6 sm:grid-cols-2">
            {THINKING.map((a) => (
              <article key={a.title} className="rounded-3xl border border-line bg-card p-7 shadow-[var(--shadow-card)]">
                <p className="eyebrow">{a.tag}</p>
                <h2 className="h3 mt-3">{a.title}</h2>
                <p className="mt-6 text-sm font-semibold text-ink-3">Coming soon</p>
              </article>
            ))}
          </div>
        </Container>
      </Section>
    </>
  );
}
