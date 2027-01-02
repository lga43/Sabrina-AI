import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const { mockRpc } = vi.hoisted(() => ({
  mockRpc: vi.fn()
}));

// We must mock the module before importing
vi.mock('@supabase/supabase-js', () => {
  return {
    createClient: vi.fn(() => ({
      rpc: mockRpc
    }))
  };
});

import { createClient } from '@supabase/supabase-js';

vi.hoisted(() => {
  process.env.VITE_SUPABASE_URL = 'http://localhost:8000';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'mock-key';
  // Sabrina port: the code reads this key. In FundsXPAI these tests passed only because
  // index.mjs loaded the real .env, which sets it.
  process.env.VITE_SUPABASE_PUBLISHABLE_KEY = 'mock-key';
  process.env.OPENAI_API_KEY = 'mock-openai';
});

// @ts-expect-error - index.mjs is untyped
import { selectKnowledgeDocs as rawSelect } from '../orchestrator.mjs';
import { extractRelevantSnippets as rawExtract } from '../knowledgeRetrieval.mjs';

const selectKnowledgeDocs = rawSelect as (query: string, ragConfig?: any) => Promise<any[]>;
const extractRelevantSnippets = rawExtract as (content: string, queryWords: string[]) => string;

describe('server knowledge retrieval RAG pipeline (Vector Search)', () => {
  
  beforeEach(() => {
    vi.clearAllMocks();
    global.fetch = vi.fn();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('should return empty array if query is empty', async () => {
    const docs = await selectKnowledgeDocs('');
    expect(docs).toEqual([]);
    expect(global.fetch).not.toHaveBeenCalled();
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it('should fetch embeddings and query supabase rpc', async () => {
    // Mock OpenAI fetch
    (global.fetch as any).mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        data: [{ embedding: [0.1, 0.2, 0.3] }]
      })
    });

    // Mock Supabase RPC
    mockRpc.mockResolvedValueOnce({
      data: [
        { id: 'doc1', title: 'Test Doc', content: 'Some content about stress testing.' }
      ],
      error: null
    });

    const docs = await selectKnowledgeDocs('stress test');

    expect(global.fetch).toHaveBeenCalledTimes(1);
    expect(mockRpc).toHaveBeenCalledWith('match_documents', {
      query_embedding: [0.1, 0.2, 0.3],
      match_threshold: 0.20,
      match_count: 5
    });

    expect(docs.length).toBeGreaterThanOrEqual(1);
    expect(docs[0].id).toBe('doc1');
  });

  it('should fall back to keyword matching if OpenAI fetch fails', async () => {
    (global.fetch as any).mockResolvedValueOnce({
      ok: false,
      statusText: 'Unauthorized'
    });

    const docs = await selectKnowledgeDocs('stress test');
    expect(docs.length).toBeGreaterThan(0);
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it('should fall back to keyword matching if Supabase RPC errors out', async () => {
    (global.fetch as any).mockResolvedValueOnce({
      ok: true,
      json: async () => ({ data: [{ embedding: [0.1] }] })
    });

    mockRpc.mockResolvedValueOnce({
      data: null,
      error: new Error('Database connection failed')
    });

    const docs = await selectKnowledgeDocs('stress test');
    expect(docs.length).toBeGreaterThan(0);
  });

  it('should extract snippets if snippets config is not explicitly disabled', async () => {
    (global.fetch as any).mockResolvedValueOnce({
      ok: true,
      json: async () => ({ data: [{ embedding: [0.1] }] })
    });

    mockRpc.mockResolvedValueOnce({
      data: [
        { 
          id: 'doc1', 
          content: Array.from({ length: 60 }, (_, i) => `Line ${i+1} is here`).join('\n') + '\nLine 61 has stress test.\n'
        }
      ],
      error: null
    });

    const docs = await selectKnowledgeDocs('stress test');
    expect(docs[0].content).toContain('Line 61');
    expect(docs[0].content.length).toBeLessThan(1000); // Snippet applied
  });

  it('should return full content if snippets config is disabled', async () => {
    (global.fetch as any).mockResolvedValueOnce({
      ok: true,
      json: async () => ({ data: [{ embedding: [0.1] }] })
    });

    const longContent = Array.from({ length: 60 }, (_, i) => `Line ${i+1} is here`).join('\n') + '\nLine 61 has stress test.\n';
    
    mockRpc.mockResolvedValueOnce({
      data: [
        { id: 'doc1', content: longContent }
      ],
      error: null
    });

    const docs = await selectKnowledgeDocs('stress test', { snippets: false });
    expect(docs[0].content.length).toBe(longContent.length);
  });
  
  describe('Snippet Utility', () => {
    it('should extract only the chunks containing the query words via utility', () => {
      const lines = Array.from({ length: 60 }, (_, idx) => `Line ${idx + 1}`);
      lines[0] = 'Line 1: match this gp';
      lines[6] = 'Line 7: match this lp';
      const content = lines.join('\n');
      const queryWords = ['gp', 'lp'];
      
      const snippet = extractRelevantSnippets(content, queryWords);
      expect(snippet).toContain("Line 1");
      expect(snippet).toContain("Line 3"); // part of chunk 1
      expect(snippet).not.toContain("Line 4");
      expect(snippet).toContain("Line 7");
    });
  });
});
