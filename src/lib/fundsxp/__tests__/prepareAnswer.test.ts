import { describe, it, expect } from 'vitest';
import { prepareAnswer } from '../client/prepareAnswer';

describe('prepareAnswer', () => {
  it('pulls follow-ups out of the text', () => {
    const r = prepareAnswer('## Executive Summary\nText.\n\n<follow_ups>["One?", "Two?", "Three?", "Four?"]</follow_ups>');
    expect(r.text).toBe('## Executive Summary\nText.');
    expect(r.followUps).toEqual(['One?', 'Two?', 'Three?']);
  });

  it('hides a follow-up block that is still streaming', () => {
    const r = prepareAnswer('Answer.\n\n<follow_ups>["Half a quest');
    expect(r.text).toBe('Answer.');
    expect(r.followUps).toEqual([]);
  });

  it('removes reasoning and executive_summary tags and applies the wording fixes', () => {
    const r = prepareAnswer('<think>internal</think><executive_summary>Raise ~$50.00M; the basket average clears.</executive_summary>');
    expect(r.text).toBe('Raise $50.00M; the basket average price clears.');
  });
});
