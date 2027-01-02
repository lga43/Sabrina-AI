import { Quote, Sparkles } from "lucide-react";
import { SCENARIOS } from "@/content/home";
import { Container, Section, SectionHead } from "@/components/ui/Layout";
import { Reveal } from "@/components/ui/Reveal";

export function Scenarios() {
  return (
    <Section tone="alt">
      <Container>
        <SectionHead eyebrow="Scenarios" title="Real-World Scenarios" />
        <div className="mt-14 grid gap-6 md:grid-cols-2">
          {SCENARIOS.map((s, i) => (
            <Reveal key={s.id} delay={i * 0.08} className="flex flex-col overflow-hidden rounded-3xl border border-line bg-card shadow-[var(--shadow-card)]">
              <div className="p-8">
                <h3 className="h3">{s.title}</h3>
                <p className="eyebrow mt-6 !text-ink-3">You Ask:</p>
                <p className="mt-3 flex gap-3 font-serif text-xl leading-snug text-ink">
                  <Quote className="mt-1 size-5 shrink-0 text-accent" aria-hidden />
                  <span>&ldquo;{s.ask}&rdquo;</span>
                </p>
              </div>
              <div className="mt-auto border-t border-line bg-accent-soft/60 p-8">
                <p className="eyebrow flex items-center gap-2">
                  <Sparkles className="size-4" aria-hidden /> Sabrina Delivers:
                </p>
                <p className="mt-3 text-ink-2">{s.deliver}</p>
              </div>
            </Reveal>
          ))}
        </div>
      </Container>
    </Section>
  );
}
