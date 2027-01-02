import { describe, it, expect, vi } from 'vitest';
import { createReasoningStripper, stripReasoningFromSse, stripReasoningText } from '../reasoningFilter.mjs';
import { stripReasoning } from '../client/stripReasoning';
import { normalizeMessages } from '../orchestrator.mjs';

function runStripper(chunks: string[]) {
  const s = createReasoningStripper();
  return chunks.map((c) => s.push(c)).join('') + s.flush();
}

function sseFromContents(contents: string[], extra: Record<string, unknown> = {}) {
  const lines = contents.map((c) =>
    `data: ${JSON.stringify({ choices: [{ delta: { content: c, ...extra }, finish_reason: null }] })}\n\n`);
  lines.push('data: [DONE]\n\n');
  const bytes = new TextEncoder().encode(lines.join(''));
  // Split into awkward 7-byte chunks to exercise line buffering.
  return new ReadableStream({
    start(controller) {
      for (let i = 0; i < bytes.length; i += 7) controller.enqueue(bytes.slice(i, i + 7));
      controller.close();
    },
  });
}

async function readVisibleContent(stream: ReadableStream) {
  const text = await new Response(stream).text();
  let content = '';
  let sawReasoning = false;
  for (const line of text.split('\n')) {
    if (!line.startsWith('data: ') || line === 'data: [DONE]') continue;
    const delta = JSON.parse(line.slice(6)).choices[0].delta;
    if (delta.reasoning !== undefined) sawReasoning = true;
    content += delta.content ?? '';
  }
  return { content, sawReasoning, raw: text };
}

describe('reasoning stripper', () => {
  it('removes a thinking block in one chunk', () => {
    expect(runStripper(['<thinking>score grid: 5+4</thinking>\n\nAnswer: 88%'])).toBe('Answer: 88%');
  });

  it('removes tags split across chunks', () => {
    expect(runStripper(['<thin', 'king>secret', ' formula</thi', 'nking>', 'Visible'])).toBe('Visible');
  });

  it('keeps text that only looks like a tag prefix', () => {
    expect(runStripper(['Price < 90', '% of NAV'])).toBe('Price < 90% of NAV');
  });

  it('drops an unclosed reasoning block at end of stream', () => {
    expect(runStripper(['Hi <thinking>never closed'])).toBe('Hi ');
  });

  it('handles <mm:think> and <think> variants', () => {
    expect(runStripper(['<mm:think>a</mm:think>X<think>b</think>Y'])).toBe('XY');
  });

  it('drops untagged reasoning that ends with an orphan closing tag', () => {
    const out = runStripper([
      'deterministic block says $27. Must follow ',
      'format and avoid prohibited words.\nPlan the table.',
      '</mm:', 'think>## Executive Summary\n\nEstimate is $27.00.',
    ]);
    expect(out).toBe('## Executive Summary\n\nEstimate is $27.00.');
  });

  it('streams answers that start with a heading without waiting for the end', () => {
    const s = createReasoningStripper();
    expect(s.push('## Executive Summary\n\nThe estimate')).toContain('Executive Summary');
  });

  it('removes a stray closing tag after the answer has started', () => {
    expect(runStripper(['## Summary\nA', '</think>B'])).toBe('## Summary\nAB');
  });

  it('recovers the answer from an unclosed reasoning block', () => {
    expect(runStripper(['<mm:think>plan the grid...\n', '## Executive Summary\n\n95.41% of NAV.']))
      .toBe('## Executive Summary\n\n95.41% of NAV.');
  });

  it('reports whether anything visible was produced', () => {
    const s = createReasoningStripper();
    s.push('<think>only reasoning');
    s.flush();
    expect(s.hasVisibleOutput()).toBe(false);
  });
});

describe('stripReasoningText', () => {
  it('matches the client-side stripper on unbalanced tags', () => {
    const samples = [
      'reasoning</mm:think>\n\n## Answer\nok',
      'A <thinking>x</thinking>B',
      '<think>draft\n## Executive Summary\nfinal',
      '<think>no answer here',
      'Plain answer with < sign',
    ];
    for (const sample of samples) {
      expect(stripReasoningText(sample)).toBe(stripReasoning(sample));
    }
  });
});

describe('stripReasoningFromSse', () => {
  it('strips thinking from streamed content and drops delta.reasoning', async () => {
    const stream = sseFromContents(
      ['<thinking>Base 70 + ', 'scores 22</thinking>', '\n\nThe secondary ', 'median price is 88%.'],
      { reasoning: 'internal' },
    );
    const { content, sawReasoning, raw } = await readVisibleContent(stripReasoningFromSse(stream));
    expect(content).toBe('The secondary median price is 88%.');
    expect(sawReasoning).toBe(false);
    expect(raw).not.toContain('Base 70');
    expect(raw).toContain('data: [DONE]');
  });

  it('uses the fallback when the stream has no visible answer', async () => {
    const lines = [
      `data: ${JSON.stringify({ choices: [{ delta: { content: '<think>all budget spent here' }, finish_reason: null }] })}`,
      `data: ${JSON.stringify({ choices: [{ delta: { content: '' }, finish_reason: 'length' }] })}`,
      'data: [DONE]',
    ].join('\n\n') + '\n\n';
    const body = new Response(lines).body!;
    const stream = stripReasoningFromSse(body, { fallback: async () => '<think>x</think>## Answer\nRetry worked' });
    const { content, raw } = await readVisibleContent(stream);
    expect(content).toBe('## Answer\nRetry worked');
    expect(raw).not.toContain('"length"');
    expect(raw).not.toContain('budget spent');
  });

  it('forwards a streamed fallback live, with one [DONE] and no reasoning', async () => {
    const empty = `data: ${JSON.stringify({ choices: [{ delta: { content: '<think>spent' }, finish_reason: 'length' }] })}\n\ndata: [DONE]\n\n`;
    const stream = stripReasoningFromSse(new Response(empty).body!, {
      fallback: async () => sseFromContents(['<think>retry plan</think>', '## Answer\n', 'Streamed retry']),
    });
    const { content, raw } = await readVisibleContent(stream);
    expect(content).toBe('## Answer\nStreamed retry');
    expect(raw.match(/\[DONE\]/g)).toHaveLength(1);
    expect(raw).not.toContain('"length"');
    expect(raw).not.toContain('retry plan');
  });

  it('sends keep-alive comments while long reasoning is being dropped', async () => {
    // Each Date.now() call advances 20s, so every dropped event looks like a long silence.
    let clock = 0;
    const spy = vi.spyOn(Date, 'now').mockImplementation(() => (clock += 20_000));
    try {
      const reasoning = Array.from({ length: 5 }, () => '');
      const { content, raw } = await readVisibleContent(
        stripReasoningFromSse(sseFromContents(['<think>long', ...reasoning, '</think>## Answer'])),
      );
      expect(content).toBe('## Answer');
      expect(raw).toContain(': keep-alive');
    } finally {
      spy.mockRestore();
    }
  });

  it('treats leaked tool-call markup as no answer and uses the fallback', async () => {
    const leak = ']<]minimax[>[<tool_call>\n]<]minimax[>[<invoke name="exec">]<]minimax[>[</input>false]<]minimax[>[</invoke>\n]<]minimax[>[</tool_call>';
    const stream = stripReasoningFromSse(sseFromContents([leak.slice(0, 40), leak.slice(40)]), {
      fallback: async () => '## Executive Summary\nRetry worked',
    });
    const { content, raw } = await readVisibleContent(stream);
    expect(content).toBe('## Executive Summary\nRetry worked');
    expect(raw).not.toContain('tool_call');
  });

  it('does not call the fallback when an answer was streamed', async () => {
    let called = false;
    const stream = stripReasoningFromSse(sseFromContents(['## Answer\nfine']), {
      fallback: async () => { called = true; return 'x'; },
    });
    const { content } = await readVisibleContent(stream);
    expect(content).toBe('## Answer\nfine');
    expect(called).toBe(false);
  });
});

describe('normalizeMessages', () => {
  it('strips reasoning blocks from assistant history', () => {
    const out = normalizeMessages([
      { role: 'user', content: 'price it' },
      { role: 'assistant', content: '<thinking>grid</thinking>\n\nAnswer' },
    ]);
    expect(out[1].content).toBe('Answer');
  });

  it('drops earlier optimization answers when a new sale request arrives', () => {
    const earlier = '## Optimization Results\nFund 6 at 18.18% of the post-sale portfolio.';
    const out = normalizeMessages([
      { role: 'user', content: 'Raise $150 million with a 20% allocation limit.' },
      { role: 'assistant', content: earlier },
      { role: 'user', content: 'Raise $150 million, no fund more than 12%, minimum average price 95% of NAV.' },
    ]);
    expect(out[1].content).not.toContain('18.18');
    expect(out[1].content).toContain('omitted');
    expect(out[0].content).toContain('20% allocation limit');
  });

  it('keeps an earlier optimization answer for a follow-up question about it', () => {
    const earlier = '## Optimization Results\nFund 6 at 18.18% of the post-sale portfolio.';
    const out = normalizeMessages([
      { role: 'user', content: 'Raise $150 million with a 20% allocation limit.' },
      { role: 'assistant', content: earlier },
      { role: 'user', content: 'Why is Fund 6 the largest after the sale?' },
    ]);
    expect(out[1].content).toContain('18.18');
  });
});
