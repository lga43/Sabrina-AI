import type { Metadata } from "next";
import { PageHero } from "@/components/ui/PageHero";
import { Container, Section, SectionHead } from "@/components/ui/Layout";
import { Button } from "@/components/ui/Button";
import { Reveal } from "@/components/ui/Reveal";
import { MEDIA } from "@/content/media";

export const metadata: Metadata = {
  title: "Our Story",
  description:
    "Sabrina AI was established in 2026 by professionals with backgrounds in capital markets, alternative assets, and artificial intelligence to create the first vertical AI to streamline manual workflows in the financial services industry.",
  alternates: { canonical: "/our-story" },
};

const BLOCKS: { title: string; body: string[] }[] = [
  {
    title: "First Product",
    body: [
      "Sabrina’s first AI, Mercury, is focused on optimizing portfolio rebalancing projects for private funds, institutional investors, and private clients that is conversational, accurate, and tailored to each user’s objectives and constraints.",
      "With Sabrina Mercury, portfolio managers and private funds can rapidly create and implement strategies to access liquidity, manage cash flow risk, and optimize total returns.",
    ],
  },
  {
    title: "Our Technology",
    body: ["Sabrina AI uses domain trained large language models (LLMs) and real-time web searching to answer queries."],
  },
  {
    title: "For Qualified Investors",
    body: [
      "Qualified investors are vulnerable to meeting cash flow budgets due to random distributions from private capital funds.",
      "Sabrina Mercury can optimize portfolios in seconds for decisions whether to create secondary sales, loan financing, structured transactions etc. based on each LP’s objectives and constraints.",
    ],
  },
  {
    title: "For Private Capital Funds",
    body: [
      "Private capital funds waste time and expense to manually (a) review and administer each secondary transfer request from limited partners; and, (b) make decisions how best to extend a fund’s life cycle whether to create continuation funds, recapitalize, loan financing etc.",
      "Sabrina Mercury can automate these workflows in seconds at scale and consistent applications based on each GP’s objectives and constraints.",
    ],
  },
  {
    title: "Low-Cost Subscriptions and Fast Implementation",
    body: ["Sabrina Mercury offers subscription plans that are priced lower than OCIO services and risk management software. Plus, implementation is typically in a few days, not over several months or with complicated manuals."],
  },
  {
    title: "White Label Versions for Large LPs, GPs, and their Advisors",
    body: ["For large organizations, we offer a white-label version on our infrastructure which can include (a) your brand, (b) your content (e.g. FAQs) and (c) your and/or our dedicated support team."],
  },
  {
    title: "Solving a Big Liquidity Problem in Alternative Assets",
    body: ["We are solving a big problem for qualified investors and private capital funds worldwide - particularly at a time when distributions continue at historical lows, which can cause negative cash flow to investors if capital calls are issued."],
  },
  {
    title: "Software and Service",
    body: ["Our secure, end-to-end encrypted enterprise-grade software with specialized admin support teams enable qualified investors and private funds to rapidly optimize portfolios and access the secondary market to generate liquidity."],
  },
  {
    title: "Legal Counsel Review",
    body: ["Periodically, outside legal counsel reviews the LLM training of Sabrina Mercury so that its responses take into consideration applicable U.S. federal securities regulations such as Section 4(a)1, Section 4(a)(7) (added under the FAST Act) and Section 4(a)(1/1/2) under the Securities Act."],
  },
  {
    title: "Confidentiality, Unlimited Rebalancing, 24/7 Access Worldwide",
    body: ["Sabrina Mercury can provide valuable benefits beyond faster speed and lower cost to qualified investors and private funds including greater confidentiality, unlimited rebalancing queries, and 24/7 access worldwide."],
  },
  {
    title: "Strategic Partners",
    body: ["We look forward to partnering with high performance private funds and qualified investors - that also wish to make the alternative asset class even more attractive."],
  },
];

export default function OurStoryPage() {
  return (
    <>
      <PageHero
        eyebrow="Our Story"
        title="Our Story"
        lede="Sabrina AI™ was established in 2026 by professionals with backgrounds in capital markets, alternative assets, and artificial intelligence to create the first vertical AI to streamline manual workflows in the financial services industry."
      />

      <Section>
        <Container className="grid items-center gap-12 lg:grid-cols-2">
          <Reveal>
            <p className="text-xl leading-relaxed text-ink-2">
              Unlike traditional services provided by search engines, OCIOs, and risk management software, Sabrina enables high performance finance professionals to make better decisions in seconds and at a fraction of the cost of traditional methods.
            </p>
          </Reveal>
          <Reveal className="relative aspect-[16/10] overflow-hidden rounded-3xl shadow-[var(--shadow-frame)]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={MEDIA.office} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover" />
          </Reveal>
        </Container>
      </Section>

      <Section tone="alt">
        <Container>
          <div className="grid gap-6 md:grid-cols-2">
            {BLOCKS.map((b, i) => (
              <Reveal key={b.title} delay={(i % 2) * 0.06} className="rounded-3xl border border-line bg-card p-8 shadow-[var(--shadow-card)]">
                <h2 className="h3">{b.title}</h2>
                <div className="mt-4 space-y-3 text-ink-2">
                  {b.body.map((p) => (
                    <p key={p}>{p}</p>
                  ))}
                </div>
              </Reveal>
            ))}
          </div>
        </Container>
      </Section>

      <Section>
        <Container narrow>
          <SectionHead align="center" title="Get in Touch" lede="Ready for the next step or have questions? We’d love to hear from you." />
          <div className="mt-8 flex justify-center">
            <Button href="/contact" variant="primary" size="lg">Contact Us</Button>
          </div>
        </Container>
      </Section>
    </>
  );
}
