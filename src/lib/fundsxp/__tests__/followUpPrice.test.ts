// Sabrina fix: a follow-up sale request with no minimum price reuses the one given earlier.
import { describe, it, expect } from 'vitest';
import { buildSystemMessage, findEarlierPriceConstraint } from '../orchestrator.mjs';
import { estimatePortfolioPricing } from '../pricingCalculator.mjs';

const funds = [
  { id: '1', name: 'Buyout Fund I', strategy: 'Buyout Large', vintage: 2015, commitment: 100e6, called: 95e6, calledPct: 95, nav: 120e6, annualDistRate: 8, annualTotalReturn: 12 },
  { id: '2', name: 'Buyout Fund II', strategy: 'Buyout Large', vintage: 2017, commitment: 200e6, called: 180e6, calledPct: 90, nav: 210e6, annualDistRate: 6, annualTotalReturn: 14 },
  { id: '3', name: 'Buyout Fund III', strategy: 'Buyout Middle Market', vintage: 2019, commitment: 250e6, called: 200e6, calledPct: 80, nav: 220e6, annualDistRate: 4, annualTotalReturn: 10 },
  { id: '4', name: 'Real Estate Fund', strategy: 'Real Estate Value Added', vintage: 2018, commitment: 150e6, called: 120e6, calledPct: 80, nav: 140e6, annualDistRate: 5, annualTotalReturn: 7 },
];
const portfolio = estimatePortfolioPricing(funds);

const attach = (text: string) => ({
  role: 'user',
  content: `=== ATTACHED FILE CONTENT (p.csv) ===\nx\n\n=== PORTFOLIO DATA (JSON) ===\n${JSON.stringify(portfolio)}\n\n=== USER MESSAGE ===\n${text}`,
});

async function promptFor(history: { role: string; content: string }[]) {
  const latest = history[history.length - 1].content;
  return (await buildSystemMessage(latest, {}, [], history)) as string;
}

describe('follow-up sale requests reuse the earlier minimum price', () => {
  it('runs the optimizer with the carried-over minimum and says so', async () => {
    const prompt = await promptFor([
      attach('Raise $50 million at a minimum average price of 85%.'),
      { role: 'assistant', content: 'Earlier answer.' },
      { role: 'user', content: 'Now raise $80 million instead, and hold Buyout Fund II. Which funds should I sell?' },
    ]);
    expect(prompt).toContain('BACKEND OPTIMIZER RESULT');
    expect(prompt).toContain('Target Secondary Proceeds: $80.00M');
    expect(prompt).toContain('Minimum Secondary Price: 85.00% of NAV');
    expect(prompt).toContain('MINIMUM PRICE CARRIED OVER');
    expect(prompt).toContain('plus the minimum price carried over');
  });

  it('uses the latest stated minimum, without a carry-over note', async () => {
    const prompt = await promptFor([
      attach('Raise $50 million at a minimum average price of 85%.'),
      { role: 'assistant', content: 'Earlier answer.' },
      { role: 'user', content: 'Now raise $80 million at a minimum average price of 90%.' },
    ]);
    expect(prompt).toContain('Minimum Secondary Price: 90.00% of NAV');
    expect(prompt).not.toContain('MINIMUM PRICE CARRIED OVER');
  });

  it('does not invent a minimum when none was ever given', async () => {
    const prompt = await promptFor([
      attach('Summarize this portfolio.'),
      { role: 'assistant', content: 'Earlier answer.' },
      { role: 'user', content: 'Now raise $80 million. Which funds should I sell?' },
    ]);
    expect(prompt).not.toContain('BACKEND OPTIMIZER RESULT');
    expect(prompt).not.toContain('MINIMUM PRICE CARRIED OVER');
  });

  it('takes the most recent earlier constraint and skips the latest message', () => {
    const found = findEarlierPriceConstraint([
      { role: 'user', content: 'Raise $50 million with a 20% discount.' },
      { role: 'user', content: 'Raise $60 million at a minimum average price of 88%.' },
      { role: 'user', content: 'Raise $70 million at a minimum average price of 99%.' },
    ]);
    expect(found?.priceFloorMatch?.[1]).toBe('88');
    expect(findEarlierPriceConstraint([{ role: 'user', content: 'minimum average price of 90%' }])).toBeNull();
  });
});
