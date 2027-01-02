import Link from "next/link";
import { FOOTER, DISCLAIMER, SITE } from "@/content/site";
import { Wordmark } from "@/components/ui/Logo";
import { Container } from "@/components/ui/Layout";

export function Footer() {
  return (
    <footer className="border-t border-line bg-paper py-16">
      <Container>
        <div className="grid gap-12 md:grid-cols-[1.6fr_1fr]">
          <div>
            <Wordmark />
            <p className="mt-6 max-w-xl text-ink-2">
              Sabrina AI is the intelligent engine designed to optimize portfolio rebalancing decisions to access liquidity, manage cash flow, and route transfers to selected parties for institutional investors and private funds.
            </p>
            <a href={SITE.linkedin} target="_blank" rel="noopener noreferrer" className="mt-6 inline-flex min-h-11 items-center rounded-lg border border-line-2 px-4 text-sm font-medium text-ink transition-colors hover:border-accent hover:text-accent">
              LinkedIn
            </a>
          </div>
          <div>
            <p className="font-serif text-lg font-semibold">Quick Links</p>
            <ul className="mt-4 grid grid-cols-2 gap-x-6 gap-y-1">
              {FOOTER.map((l) => (
                <li key={l.href}>
                  <Link href={l.href} className="inline-flex min-h-9 items-center text-ink-2 transition-colors hover:text-accent">
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </div>
        <div className="mt-12 border-t border-line pt-8">
          <p className="max-w-4xl text-[0.8rem] leading-relaxed text-ink-3">{DISCLAIMER}</p>
          <div className="mt-5 flex flex-col justify-between gap-3 text-sm text-ink-3 sm:flex-row">
            <p>© 2026 Sabrina Technologies, LLC. All rights reserved.</p>
            <p className="flex flex-wrap gap-5">
              <Link href="/disclaimer" className="hover:text-accent">Disclaimer</Link>
              <Link href="/privacy" className="hover:text-accent">Privacy Policy</Link>
              <Link href="/terms" className="hover:text-accent">Terms of Service</Link>
            </p>
          </div>
        </div>
      </Container>
    </footer>
  );
}
