import type { Metadata } from "next";
import { Hero } from "@/components/home/Hero";
import { Capabilities, Comparison, DemoBand, FinalCta, PricingTeaser, SolutionBlock } from "@/components/home/Sections";
import { Scenarios } from "@/components/home/Scenarios";
import { JsonLd } from "@/components/seo/JsonLd";
import { SITE } from "@/content/site";

export const metadata: Metadata = {
  title: { absolute: "Sabrina AI – Secondary Market Private Fund Risk Management" },
  description:
    "The intelligent engine designed to optimize portfolio rebalancing decisions to access liquidity, manage cash flow, and route transfers to selected parties for institutional investors and private funds.",
  alternates: { canonical: "/" },
};

export default function Home() {
  return (
    <>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "SoftwareApplication",
          name: "Sabrina AI",
          applicationCategory: "BusinessApplication",
          operatingSystem: "Web",
          publisher: { "@type": "Organization", name: SITE.name },
        }}
      />
      <Hero />
      <SolutionBlock />
      <Capabilities />
      <DemoBand />
      <Scenarios />
      <PricingTeaser />
      <Comparison />
      <FinalCta />
    </>
  );
}
