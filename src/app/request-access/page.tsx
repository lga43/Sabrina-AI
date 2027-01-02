import type { Metadata } from "next";
import { Container } from "@/components/ui/Layout";
import { LeadForm } from "@/components/forms/LeadForm";
import { FACTS } from "@/content/site";
import { Check } from "lucide-react";

export const metadata: Metadata = {
  title: "Request Access",
  description: "Request access to Sabrina or book a demo. For institutional investors, private funds and secondary advisors.",
  alternates: { canonical: "/request-access" },
};

export default function RequestAccessPage() {
  return (
    <section className="bg-paper py-14 sm:py-24">
      <Container>
        <div className="grid gap-14 lg:grid-cols-[1fr_1.1fr]">
          <div>
            <p className="eyebrow mb-5">Request Access</p>
            <h1 className="display !text-[clamp(2.4rem,5vw,4.2rem)]">See Sabrina on your portfolio.</h1>
            <p className="lede mt-6 max-w-lg">Tell us about your firm and what you want to solve. We will set up a walkthrough with your own scenarios.</p>
            <ul className="mt-10 space-y-4">
              {[`We reply within ${FACTS.replyTime}`, "A short walkthrough, built around your goal", "Setup in " + FACTS.setupTime.toLowerCase(), "For qualified investors and institutions"].map((t) => (
                <li key={t} className="flex gap-3 text-ink-2">
                  <Check className="mt-1 size-4 shrink-0 text-accent" aria-hidden />
                  {t}
                </li>
              ))}
            </ul>
          </div>
          <div className="rounded-3xl border border-line bg-card p-6 shadow-[var(--shadow-card)] sm:p-9">
            <LeadForm source="request-access-page" variant="full" />
          </div>
        </div>
      </Container>
    </section>
  );
}
