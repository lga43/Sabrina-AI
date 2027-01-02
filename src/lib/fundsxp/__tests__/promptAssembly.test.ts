import { describe, it, expect, vi } from 'vitest';

vi.mock('../knowledgeRetrieval.mjs', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../knowledgeRetrieval.mjs')>();
  return {
    ...actual,
    selectKnowledgeDocs: vi.fn(async (query: string) => {
      if (query.includes('unrelated')) {
        return [{
          title: 'FundsXP General Platform FAQ',
          filename: 'fundsxp_faq.docx',
          category: 'General Platform FAQ',
          content: 'FAQ content...'
        }];
      }
      if (query.includes('Iran')) {
        return [{
          title: 'Geopolitical Rebalancing Strategy (Iran Risk)',
          filename: 'geopolitical-rebalancing-iran-risk.docx',
          category: 'Geopolitical Risk',
          content: 'Geopolitical risk management content...'
        }];
      }
      if (query.includes('continuation')) {
        return [{
          title: 'Multi-Asset Continuation Vehicle Term Sheet',
          filename: 'gp-multiasset-continuation-fund.docx',
          category: 'Continuation Fund',
          content: 'Continuation fund management fee content...'
        }];
      }
      return [];
    }),
  };
});

// Sabrina port: basePriceConfig.json is a bundled import, so mock the module instead of fs.
vi.mock('../basePriceConfig.json', () => ({ default: { buyout: 70.15, venture: 62.35 } }));

import { buildSystemMessage as rawBuild, normalizeMessages as rawNormalize } from '../orchestrator.mjs';
import { FUNDSXP_SYSTEM_PROMPT as rawPrompt } from '../prompt.mjs';

const buildSystemMessage = rawBuild as (latestUserMessage: string, ragConfig?: { chainOfThought?: boolean; xmlContext?: boolean }) => Promise<string>;
const normalizeMessages = rawNormalize as (messages: Array<{ role: string; content: unknown }>, ragConfig?: { contextSummarization?: boolean }) => Array<{ role: 'user' | 'assistant'; content: string }>;
const FUNDSXP_SYSTEM_PROMPT = rawPrompt as string;

type TestMessage = { role: string; content: unknown };

describe('server prompt assembly pipeline', () => {
  describe('buildSystemMessage', () => {
    it('should include the core FUNDSXP_SYSTEM_PROMPT', async () => {
      const prompt = await buildSystemMessage('');
      expect(prompt).toContain(FUNDSXP_SYSTEM_PROMPT);
    });

    it('should append selected knowledge base context when matching query keywords exist', async () => {
      const prompt = await buildSystemMessage('Iran war geopolitical rebalancing');
      expect(prompt).toContain('=== INGESTED INSTITUTIONAL KNOWLEDGEBASE & MANUALS ===');
      expect(prompt).toContain('Geopolitical Rebalancing Strategy (Iran Risk)');
    });

    it('should require source labels in default answers', async () => {
      const prompt = await buildSystemMessage('continuation fund management fee');
      expect(prompt).toContain('SOURCE LABEL REQUIREMENTS');
    });

    it('should list selected source labels for plain-text context', async () => {
      const prompt = await buildSystemMessage('continuation fund management fee', { xmlContext: false });
      expect(prompt).toContain('=== AVAILABLE SOURCE LABELS ===');
      expect(prompt).toContain('[Source: Multi-Asset Continuation Vehicle Term Sheet - Continuation Fund]');
    });

    it('should inject deterministic pricing calculator output for pricing estimate prompts', async () => {
      // A sub-strategy is named: broad strategies ("buyout fund") now ask for one instead.
      const prompt = await buildSystemMessage('Estimate secondary price for an 8 year old buyout large fund, 85% called, 1.3x TVPI, Western Europe, offshore feeder fund.');

      expect(prompt).toContain('=== DETERMINISTIC PRICING CALCULATOR RESULT ===');
      expect(prompt).toContain('Secondary Median Price Estimate: 81.88 of NAV'); // with this file's mocked base prices
      expect(prompt).toContain('CRITICAL INSTRUCTION: The number below is the ONLY authorised FundsXP Secondary Median Price Estimate');
      expect(prompt).toContain('[Source: FundsXP Median Secondary Price Calculator - Pricing]');
    });

    it('should include the general FAQ fallback if no matches are found', async () => {
      const prompt = await buildSystemMessage('unrelated random query');
      expect(prompt).toContain('=== INGESTED INSTITUTIONAL KNOWLEDGEBASE & MANUALS ===');
      expect(prompt).toContain('FundsXP General Platform FAQ (fundsxp_faq.docx)');
      expect(prompt).toContain('[Source: FundsXP General Platform FAQ - General Platform FAQ]');
    });

    it('should include strict anti-hallucination and CoT instructions when ragConfig.chainOfThought is true', async () => {
      const prompt = await buildSystemMessage('', { chainOfThought: true });
      expect(prompt).toContain('STRICT ANTI-HALLUCINATION RULES');
      expect(prompt).toContain('<thinking>');
    });

    it('should NOT include CoT instructions when ragConfig.chainOfThought is false or undefined', async () => {
      const promptFalse = await buildSystemMessage('', { chainOfThought: false });
      expect(promptFalse).not.toContain('<thinking>');
      
      const promptUndefined = await buildSystemMessage('');
      expect(promptUndefined).not.toContain('<thinking>');
    });

    it('should format ingested knowledge base using XML tags when ragConfig.xmlContext is true', async () => {
      const prompt = await buildSystemMessage('Iran war', { xmlContext: true });
      expect(prompt).toContain('<documents>');
      expect(prompt).toContain('<document>');
      expect(prompt).toContain('<title>Geopolitical Rebalancing Strategy (Iran Risk)');
      expect(prompt).toContain('<source_label>[Source: Geopolitical Rebalancing Strategy (Iran Risk) - Geopolitical Risk]</source_label>');
      expect(prompt).toContain('</documents>');
      expect(prompt).not.toContain('--- DOCUMENT:');
    });

    it('should format ingested knowledge base using markdown/plain-text when ragConfig.xmlContext is false or undefined', async () => {
      const prompt = await buildSystemMessage('Iran war', { xmlContext: false });
      expect(prompt).not.toContain('<documents>');
      expect(prompt).toContain('--- DOCUMENT: Geopolitical Rebalancing Strategy (Iran Risk)');
    });
  });

  describe('normalizeMessages', () => {
    it('should filter out system messages or messages with wrong shapes', () => {
      const input: TestMessage[] = [
        { role: 'system', content: 'system message' },
        { role: 'user', content: 'hello user' },
        { role: 'assistant', content: 'hello assistant' },
        { role: 'invalid', content: 'invalid role' },
        { role: 'user', content: 123 }, // invalid type
      ];

      const result = normalizeMessages(input as unknown as Array<{ role: 'user' | 'assistant'; content: string }>);
      expect(result).toEqual([
        { role: 'user', content: 'hello user' },
        { role: 'assistant', content: 'hello assistant' },
      ]);
    });

    it('should slice the list to the last 30 messages', () => {
      const input = Array.from({ length: 40 }, (_, idx) => ({
        role: idx % 2 === 0 ? 'user' : 'assistant',
        content: `msg-${idx}`,
      }));

      const result = normalizeMessages(input as unknown as Array<{ role: 'user' | 'assistant'; content: string }>);
      expect(result.length).toBe(30);
      expect(result[0].content).toBe('msg-10');
      expect(result[29].content).toBe('msg-39');
    });

    it('should truncate message contents to a maximum of 20,000 characters', () => {
      const longString = 'a'.repeat(25_000);
      const input = [{ role: 'user', content: longString }];

      const result = normalizeMessages(input as unknown as Array<{ role: 'user' | 'assistant'; content: string }>);
      expect(result[0].content.length).toBe(20_000);
      expect(result[0].content).toBe('a'.repeat(20_000));
    });

    it('should slice the list to the last 8 messages when contextSummarization is true', () => {
      const input = Array.from({ length: 15 }, (_, idx) => ({
        role: idx % 2 === 0 ? 'user' : 'assistant',
        content: `msg-${idx}`,
      }));

      const result = normalizeMessages(input as unknown as Array<{ role: 'user' | 'assistant'; content: string }>, { contextSummarization: true });
      expect(result.length).toBe(8);
      expect(result[0].content).toBe('msg-7');
      expect(result[7].content).toBe('msg-14');
    });

    it('should truncate message contents to a maximum of 4,000 characters when contextSummarization is true', () => {
      const longString = 'a'.repeat(6_000);
      const input = [{ role: 'user', content: longString }];

      const result = normalizeMessages(input as unknown as Array<{ role: 'user' | 'assistant'; content: string }>, { contextSummarization: true });
      expect(result[0].content.length).toBe(4_000);
      expect(result[0].content).toBe('a'.repeat(4_000));
    });
  });
});
