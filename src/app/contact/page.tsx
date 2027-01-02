import type { Metadata } from "next";
import { Container } from "@/components/ui/Layout";
import { LeadForm } from "@/components/forms/LeadForm";
import { SITE, FACTS } from "@/content/site";

export const metadata: Metadata = {
  title: "Contact",
  description: "Get in touch with the Sabrina AI team.",
  alternates: { canonical: "/contact" },
};

export default function ContactPage() {
  return (
    <section className="bg-paper py-14 sm:py-24">
      <Container>
        <div className="grid gap-14 lg:grid-cols-[1fr_1.1fr]">
          <div>
            <p className="eyebrow mb-5">Contact</p>
            <h1 className="display !text-[clamp(2.4rem,5vw,4.2rem)]">Talk to the team.</h1>
            <p className="lede mt-6 max-w-lg">Questions about Sabrina, pricing or security? We reply within {FACTS.replyTime}.</p>
            <dl className="mt-10 space-y-5">
              <div>
                <dt className="eyebrow">Email</dt>
                <dd className="mt-1"><a className="text-accent underline underline-offset-4" href={`mailto:${SITE.email}`}>{SITE.email}</a></dd>
              </div>
              <div>
                <dt className="eyebrow">LinkedIn</dt>
                <dd className="mt-1"><a className="text-accent underline underline-offset-4" href={SITE.linkedin} target="_blank" rel="noopener noreferrer">Sabrina AI on LinkedIn</a></dd>
              </div>
            </dl>
          </div>
          <div className="rounded-3xl border border-line bg-card p-6 shadow-[var(--shadow-card)] sm:p-9">
            <LeadForm source="contact-page" variant="full" />
          </div>
        </div>
      </Container>
    </section>
  );
}
