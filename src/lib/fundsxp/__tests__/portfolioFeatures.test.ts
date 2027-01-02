import { describe, it, expect, vi, afterEach } from 'vitest';
import { Packer } from 'docx';
import mammoth from 'mammoth';
import { parseVerdict, classifyPortfolio } from '../../portfolios/classify';
import { buildChatDocx, chatFileName, chatTitle } from '../../export/chatDocx';

describe('parseVerdict', () => {
  it('reads the JSON reply', () => {
    expect(parseVerdict('{"isPortfolio": true, "confidence": 0.97, "name": "PE Funds", "reason": "Lists 10 funds with NAV."}')).toEqual({
      isPortfolio: true, confidence: 0.97, name: 'PE Funds', reason: 'Lists 10 funds with NAV.',
    });
  });

  it('finds JSON inside other text and clamps confidence', () => {
    expect(parseVerdict('Sure:\n```json\n{"isPortfolio": false, "confidence": 3, "name": "", "reason": "A memo."}\n```')).toEqual({
      isPortfolio: false, confidence: 1, name: null, reason: 'A memo.',
    });
  });

  it('rejects replies without a boolean verdict', () => {
    expect(parseVerdict('{"isPortfolio": "yes"}')).toBeNull();
    expect(parseVerdict('no json here')).toBeNull();
  });
});

describe('classifyPortfolio', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('uses the AI verdict', async () => {
    process.env.OPENROUTER_API_KEY = 'test-key';
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ choices: [{ message: { content: '{"isPortfolio": true, "confidence": 0.9, "name": "Buyout book", "reason": "Fund list."}' } }] }))));
    const v = await classifyPortfolio('book.xlsx', 'Fund,NAV\nA,10', 1);
    expect(v).toMatchObject({ isPortfolio: true, name: 'Buyout book', source: 'ai' });
  });

  it('falls back to the parser count when the AI call fails', async () => {
    process.env.OPENROUTER_API_KEY = 'test-key';
    vi.stubGlobal('fetch', vi.fn(async () => new Response('busy', { status: 503 })));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(await classifyPortfolio('book.xlsx', 'Fund,NAV\nA,10', 3)).toMatchObject({ isPortfolio: true, source: 'parser' });
    expect(await classifyPortfolio('memo.txt', 'Board update', 0)).toMatchObject({ isPortfolio: false, source: 'parser' });
  });
});

const chat = [
  {
    role: 'user' as const,
    content: '=== ATTACHED FILE CONTENT (book.csv) ===\nFund,NAV\n\n=== USER MESSAGE ===\nPrice my portfolio\nplease',
  },
  {
    role: 'assistant' as const,
    content:
      '<think>hidden</think>## Executive Summary\nBlended price is **95.4%**.\n\n| Fund | Price |\n|---|---|\n| Buyout III | 97% |\n\n```json\n[{"Fund":"Real Estate","Price":"92%"}]\n```\n- First point\n1. Step one\n<follow_ups>["Next?"]</follow_ups>',
  },
];

/** Build the .docx and read it back as HTML, as Word-style readers see it. */
async function docText(doc: ReturnType<typeof buildChatDocx>) {
  const buffer = await Packer.toBuffer(doc);
  return (await mammoth.convertToHtml({ buffer })).value;
}

describe('chat export', () => {
  it('names the file after the typed question', () => {
    expect(chatTitle(chat)).toBe('Price my portfolio');
    expect(chatFileName(chat)).toBe('Price_my_portfolio.docx');
    expect(chatFileName([])).toBe('Sabrina_Analysis.docx');
  });

  it('writes the question, answer and both table kinds, without hidden parts', async () => {
    const xml = await docText(buildChatDocx(chat));
    expect(xml).toContain('Price my portfolio');
    expect(xml).toContain('Executive Summary');
    expect(xml).toContain('95.4%');
    expect(xml).toContain('Buyout III');
    expect(xml).toContain('Real Estate');
    expect(xml).toContain('First point');
    expect(xml.match(/<table>/g)).toHaveLength(2);
    expect(xml).not.toContain('hidden');
    expect(xml).not.toContain('Next?');
    expect(xml).not.toContain('Fund,NAV');
    expect(xml).not.toContain('ATTACHED FILE');
  });
});
