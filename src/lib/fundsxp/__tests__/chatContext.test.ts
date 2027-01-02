import { describe, it, expect } from 'vitest';
import {
  buildSystemMessage,
  normalizeMessages,
  parseAttachedMessage,
  removePortfolioData,
  findPortfolioInHistory,
} from '../orchestrator.mjs';
import {
  extractPricingInputs,
  extractFundInputs,
  vintageToAgeYears,
  lookupStrategyRiskProfile,
} from '../pricingCalculator.mjs';

const fund = (id: number, overrides: Record<string, unknown> = {}) => ({
  id: `Fund ${id}`,
  name: `Fund ${id}`,
  strategy: 'Buyout Mega',
  vintage: 2020,
  commitment: 100_000_000,
  nav: 100_000_000,
  calledPct: 80,
  unfunded: 20_000_000,
  annualDistRate: 5,
  annualTotalReturn: 8,
  secondaryPricePercent: 90,
  estimatedQuarterlyDistributions: 1_250_000,
  ...overrides,
});
// Same shape as /api/parse-file returns: an array of priced funds.
const portfolio = [fund(1), fund(2, { strategy: 'Infrastructure', secondaryPricePercent: 92, annualTotalReturn: 2 })];

const uploadMessage = (userText: string) =>
  `=== ATTACHED FILE CONTENT (book.docx) ===\nFund 1 Buyout Mega 2020\n\n` +
  `=== PORTFOLIO DATA (JSON) ===\n${JSON.stringify(portfolio)}\n\n=== USER MESSAGE ===\n${userText}`;

const blocks = (system: string) =>
  [...system.matchAll(/=== ((?:DETERMINISTIC|CONTINUATION|PORTFOLIO VALUATION|BACKEND OPTIMIZER)[^=]*?) ===/g)].map((m) => m[1]);

describe('attached-file messages', () => {
  it('splits file text, portfolio JSON and the typed message', () => {
    const parsed = parseAttachedMessage(uploadMessage('Raise $10M'));
    expect(parsed?.fileName).toBe('book.docx');
    expect(parsed?.fileText).toBe('Fund 1 Buyout Mega 2020');
    expect(JSON.parse(parsed!.portfolioJson!)).toHaveLength(2);
    expect(parsed?.userText).toBe('Raise $10M');
  });

  it('removes the portfolio JSON but keeps the rest', () => {
    const cleaned = removePortfolioData(uploadMessage('Raise $10M'));
    expect(cleaned).not.toContain('PORTFOLIO DATA');
    expect(cleaned).toContain('Fund 1 Buyout Mega 2020');
    expect(cleaned).toContain('Raise $10M');
  });

  it('finds the most recent portfolio in the chat history', () => {
    const history = [
      { role: 'user', content: uploadMessage('first') },
      { role: 'assistant', content: 'answer' },
      { role: 'user', content: 'Raise $10M' },
    ];
    expect(findPortfolioInHistory(history)).toHaveLength(2);
    expect(findPortfolioInHistory([{ role: 'user', content: 'hello' }])).toBeNull();
  });
});

describe('normalizeMessages history trimming', () => {
  it('never sends portfolio JSON and keeps only the latest file text', () => {
    const out = normalizeMessages([
      { role: 'user', content: uploadMessage('first upload') },
      { role: 'assistant', content: 'a1' },
      { role: 'user', content: uploadMessage('second upload').replace('book.docx', 'book2.docx') },
    ]);
    expect(out.some((m) => m.content.includes('PORTFOLIO DATA'))).toBe(false);
    expect(out[0].content).toBe('[Attached file earlier in this chat: book.docx]\n\nfirst upload');
    expect(out[2].content).toContain('Fund 1 Buyout Mega 2020');
  });

  it('leaves saved failure notices out of the history', () => {
    const out = normalizeMessages([
      { role: 'user', content: 'Raise $60M' },
      { role: 'assistant', content: 'Error: The response timed out because the server stopped sending data. Please try again.' },
      { role: 'user', content: 'Raise $60M' },
      { role: 'assistant', content: '_Response stopped._' },
      { role: 'user', content: 'q3' },
      { role: 'assistant', content: 'No answer was returned for this request. Please try again, or rephrase the question.' },
      { role: 'assistant', content: 'Error: in a real answer\nwith more lines' },
    ]);
    expect(out.map((m) => m.role)).toEqual(['user', 'user', 'user', 'assistant']);
  });

  it('keeps the two latest answers in full and shortens older long ones', () => {
    const long = 'x'.repeat(10_000);
    const out = normalizeMessages([
      { role: 'user', content: 'q1' }, { role: 'assistant', content: long },
      { role: 'user', content: 'q2' }, { role: 'assistant', content: long },
      { role: 'user', content: 'q3' }, { role: 'assistant', content: long },
    ]);
    expect(out[1].content).toContain('[Earlier answer shortened.]');
    expect(out[1].content.length).toBeLessThan(4100);
    expect(out[3].content).toHaveLength(10_000);
    expect(out[5].content).toHaveLength(10_000);
  });
});

describe('buildSystemMessage engine selection', () => {
  it('gives a portfolio follow-up the optimizer even without a new upload', async () => {
    const history = [
      { role: 'user', content: uploadMessage('Summarize this portfolio.') },
      { role: 'assistant', content: 'summary' },
      { role: 'user', content: 'Raise $50M with a max discount of 15%. What combination should I sell?' },
    ];
    const system = await buildSystemMessage(history[2].content, {}, [], history);
    expect(blocks(system)).toEqual(['PORTFOLIO VALUATION ENGINE (GROUND TRUTH ARITHMETIC)', 'BACKEND OPTIMIZER RESULT (ARITHMETIC VALIDATED)']);
    expect(system).not.toContain('"secondaryPricePercent"'); // raw JSON never reaches the prompt
  });

  it('does not add a single-fund price to a portfolio question', async () => {
    const msg = uploadMessage('Summarize this portfolio and give me the secondary price for each fund.');
    const system = await buildSystemMessage(msg, {}, [{ portfolio }], [{ role: 'user', content: msg }]);
    expect(blocks(system)).toEqual(['PORTFOLIO VALUATION ENGINE (GROUND TRUTH ARITHMETIC)']);
  });

  it('keeps the portfolio out of unrelated questions in the same chat', async () => {
    const history = [
      { role: 'user', content: uploadMessage('Summarize this portfolio.') },
      { role: 'assistant', content: 'summary' },
      { role: 'user', content: 'What is the value of a warrant with share price $5, exercise price $5, 7 years to maturity?' },
    ];
    const system = await buildSystemMessage(history[2].content, {}, [], history);
    expect(blocks(system)).toEqual(['DETERMINISTIC WARRANT PRICING RESULT']);
  });

  it('gives a single fund question exactly one price', async () => {
    const msg = 'What is the secondary median price estimate for a buyout middle market fund, 2018 vintage, 85% called, USA, 1.6x TVPI, $1.5B fund size?';
    const system = await buildSystemMessage(msg, {}, [], [{ role: 'user', content: msg }]);
    const prices = [...system.matchAll(/secondary median price estimate:\s*([\d.]+)/gi)].map((m) => m[1]);
    expect(new Set(prices).size).toBe(1);
  });

  it('asks for the sub-strategy instead of pricing a broad strategy', async () => {
    for (const msg of [
      'What is the secondary median price estimate for a buyout fund, 2018 vintage, 85% called, USA, 1.6x TVPI, $1.5B fund size?',
      'Estimate the secondary price for a venture fund, 2014 vintage, 95% called, Western Europe, 2.1x multiple, $800M fund size.',
    ]) {
      const system = await buildSystemMessage(msg, {}, [], [{ role: 'user', content: msg }]);
      expect(system).toContain('There is NO secondary median price estimate for this query');
      expect(system).not.toMatch(/secondary median price estimate:\s*[\d.]+/i);
      expect(system).not.toContain('DOCUMENT: Fund Secondary Price Framework');
    }
  });

  it('does not attach an earlier stock price to a continuation-fund terms question', async () => {
    const history = [
      { role: 'user', content: 'Now price common stock in a private company, last round $30 per share, revenue growth 15%, cash flow negative.' },
      { role: 'assistant', content: '$27.00 per share' },
      { role: 'user', content: 'Evaluate the continuation fund terms against my objectives: projected net MOIC 2.2x, IRR 18%, management fee 1%, carry 12.5%, preferred return 8%. My objectives are 2.0x MOIC and 15% IRR.' },
    ];
    const system = await buildSystemMessage(history[2].content, {}, [], history);
    expect(blocks(system)).toEqual(['CONTINUATION FUND TERMS EVALUATION RESULT']);
  });

  it('states the minimum-price definition, names funds below it, and never says "hard constraint"', async () => {
    const msg = uploadMessage('Raise $50M with a minimum price of 94.5% of NAV.');
    const system = await buildSystemMessage(msg, {}, [{ portfolio }], [{ role: 'user', content: msg }]);
    expect(system).toContain('BACKEND OPTIMIZER RESULT');
    // The server re-prices funds itself (Fund 1 95.01%, Fund 2 94.41%), ignoring sent prices.
    expect(system).toMatch(/every fund sold must be at or above 94.5% on its own, Fund 2 \(94\.41%\) could not be sold/);
    expect(system).toMatch(/Hold Rationale/);
    const engineText = system.slice(system.indexOf('=== PORTFOLIO VALUATION ENGINE'));
    expect(engineText).not.toMatch(/hard constraint(?!")/i);
  });

  it('gives no price and no formula document when the strategy is ambiguous', async () => {
    const msg = 'Estimate the secondary price for a continuation fund, single asset buyout, 90% capital called, 4 year projected holding period, USA, 1.8x TVPI.';
    const system = await buildSystemMessage(msg, {}, [], [{ role: 'user', content: msg }]);
    expect(system).toContain('AMBIGUOUS_STRATEGY');
    expect(system).toContain('There is NO secondary median price estimate for this query');
    expect(system).not.toMatch(/secondary median price estimate:\s*[\d.]+/i);
    expect(system).not.toContain('DOCUMENT: FundsXP Continuation Fund Secondary Pricing Formula');
    expect(system).not.toContain('DOCUMENT: Fund Secondary Price Framework');
  });

  it('tells the terms evaluation to use only the user’s deal facts', async () => {
    const msg = 'Evaluate the continuation fund terms against my objectives: projected net MOIC 2.2x, IRR 18%, management fee 1%, carry 12.5%, preferred return 8%. My objectives are 2.0x MOIC and 15% IRR.';
    const system = await buildSystemMessage(msg, {}, [], [{ role: 'user', content: msg }]);
    expect(system).toContain('DEAL FACTS: Evaluate only the terms the user stated');
  });

  it('asks about the minimum-price definition only when it changes the result', async () => {
    const unchanged = uploadMessage('Raise $50M with a minimum price of 80% of NAV.');
    const sysA = await buildSystemMessage(unchanged, {}, [{ portfolio }], [{ role: 'user', content: unchanged }]);
    expect(sysA).toContain('so the result is the same under either reading. Do not ask the user to confirm the definition.');
    // "Minimum average price" already chooses the average reading: no per-fund reading at all.
    const average = uploadMessage('Raise $50M with a minimum average price of 80% of NAV.');
    const sysAvg = await buildSystemMessage(average, {}, [{ portfolio }], [{ role: 'user', content: average }]);
    expect(sysAvg).toContain('do not describe what would happen if each fund had to clear it on its own');
    expect(sysAvg).not.toContain('under either reading');
    const impossible = uploadMessage('Raise $50M with a minimum price of 100% of NAV.');
    const sysB = await buildSystemMessage(impossible, {}, [{ portfolio }], [{ role: 'user', content: impossible }]);
    expect(sysB).toContain('Do not ask whether the minimum applies to the average or to each fund');
    // With "average" in the request, even an unreachable minimum gets no per-fund aside.
    const impossibleAvg = uploadMessage('Raise $50M with a minimum average price of 100% of NAV.');
    const sysC = await buildSystemMessage(impossibleAvg, {}, [{ portfolio }], [{ role: 'user', content: impossibleAvg }]);
    expect(sysC).toContain('do not describe what would happen if each fund had to clear it on its own');
  });

  it('precomputes every trade-off matrix row from this basket', async () => {
    const msg = uploadMessage('Raise $50M with a minimum average price of 80% of NAV.');
    const system = await buildSystemMessage(msg, {}, [{ portfolio }], [{ role: 'user', content: msg }]);
    expect(system).toContain('TRADE-OFF MATRIX ROWS');
    expect(system).toMatch(/\| (?:Hold|Partial|Sell) \| \d+\.\d{2} \| \d+\.\d{2} \| \d+\.\d{2}\n/);
    expect(system).toMatch(/- Total \| [\d.]+ \(weighted-average of the funds sold\)/);
  });

  it('reads a decimal distribution floor', async () => {
    const msg = uploadMessage('Raise $50M with a minimum average price of 80% of NAV while keeping at least $1.75 million per quarter in distributions.');
    const system = await buildSystemMessage(msg, {}, [{ portfolio }], [{ role: 'user', content: msg }]);
    expect(system).toContain('Minimum Quarterly Distributions Preserved: $1.75M/quarter');
  });

  it('reads "minimum average price" wording as the minimum price', async () => {
    for (const phrase of ['a minimum average price of 94.5% of NAV', 'a minimum weighted-average price of 94.5%', 'a minimum price of 94.5% of NAV']) {
      const msg = uploadMessage(`Raise $50M with ${phrase}.`);
      const system = await buildSystemMessage(msg, {}, [{ portfolio }], [{ role: 'user', content: msg }]);
      expect(system).toContain('Minimum Secondary Price: 94.50% of NAV');
    }
  });

  it('presents a Lagrange compromise with a trade-off frontier when the minimum price is out of reach', async () => {
    const msg = uploadMessage('Raise $50M with a minimum price of 100% of NAV.');
    const system = await buildSystemMessage(msg, {}, [{ portfolio }], [{ role: 'user', content: msg }]);
    expect(system).toContain('COMPROMISE: No basket can raise');
    expect(system).toContain('TRADE-OFF FRONTIER');
    expect(system).toContain('shadow price');
    expect(system).not.toContain('NO FEASIBLE SALE BASKET');
    expect(system).toContain('"Optimization Results"');
    expect(system).not.toMatch(/blended floor|Blended Portfolio Secondary Price/);
  });

  it('includes each fund’s risk profile, or says it is not in the table', async () => {
    const msg = uploadMessage('Summarize this portfolio.');
    const system = await buildSystemMessage(msg, {}, [{ portfolio }], [{ role: 'user', content: msg }]);
    expect(system).toMatch(/Fund 1: [^\n]*Risk Profile = Low to Moderate/);
    expect(system).toMatch(/Fund 2: [^\n]*not in the ingested risk-profile table/);
  });
});

describe('pricing input parsing', () => {
  it('reads the vintage in either word order', () => {
    const age = new Date().getFullYear() - 2018;
    expect(vintageToAgeYears('a buyout fund, 2018 vintage')).toBe(age);
    expect(vintageToAgeYears('vintage 2018')).toBe(age);
    expect(vintageToAgeYears('vintage year: 2018')).toBe(age);
    expect(vintageToAgeYears('raised in 2018')).toBeUndefined();
    expect(extractPricingInputs('buyout fund, 2018 vintage, 85% called').fundAgeYears).toBe(age);
    expect(extractFundInputs('buyout mega fund, 2018 vintage, 85% called').fundAgeYears ?? extractFundInputs('buyout mega fund, 2018 vintage, 85% called').ageYears).toBe(age);
  });

  it('reads "$1.5B fund size" and "$800M fund size" but not an LP stake', () => {
    expect(extractPricingInputs('85% called, $1.5B fund size').fundCommitmentMillions).toBe(1500);
    expect(extractPricingInputs('85% called, $800M fund size').fundCommitmentMillions).toBe(800);
    expect(extractPricingInputs('85% called, my $20M fund interest').fundCommitmentMillions).toBeUndefined();
  });

  it('maps portfolio strategy labels to risk profiles', () => {
    expect(lookupStrategyRiskProfile('Buyout Middle-Mkt')?.risk).toBeTruthy();
    expect(lookupStrategyRiskProfile('Distressed Debt')?.risk).toBeTruthy();
    expect(lookupStrategyRiskProfile('Infrastructure')).toBeNull();
  });
});

describe('portfolio sale request with no portfolio attached', () => {
  it('never prices a single fund from the sale wording', async () => {
    const history = [
      { role: 'user', content: 'Raise $150 million, with constraints 1) hold the buyout funds and 2) minimum average price of 100% of NAV on sale' },
      { role: 'assistant', content: 'ok' },
      { role: 'user', content: 'Raise $150 million at a minimum average price of 90% of NAV. Weights: distributions 60%, returns 30%, uncalled 10%.' },
    ];
    const system = await buildSystemMessage(history[2].content, {}, [], history);
    expect(system).toContain('NO PORTFOLIO ATTACHED');
    expect(system).not.toMatch(/Secondary Median Price Estimate: \d/);
    expect(system).not.toContain('DETERMINISTIC PRICING CALCULATOR RESULT');
    expect(system).not.toContain('DETERMINISTIC FUND SECONDARY PRICE RESULT');
  });

  it('still prices a single fund question', async () => {
    const msg = 'What is the secondary price of a 2019 buyout large cap fund, 80% called, North America?';
    const system = await buildSystemMessage(msg, {}, [], [{ role: 'user', content: msg }]);
    expect(system).not.toContain('NO PORTFOLIO ATTACHED');
  });
});
