import { createClient } from '@supabase/supabase-js';
// Sabrina port: the documents are bundled as static imports instead of read from disk.
import { KNOWLEDGE_DOCS } from './knowledge/index.mjs';

const getEnv = (key) => process.env[key] || '';
let supabase = null;

const legacyKeywordsMap = {
  'family-office-stress-tests': [
    'stress', 'test', 'drawdown', 'haircut', 'scenario', 'matrix', 'resilience',
    'clustering', 'stress test', 'scenario analysis', 'liquidity runway', 'margin call',
    'collateral', 'capital call clustering', 'distribution shortfall', 'reverse stress test',
    'portfolio markdown', 'family office', 'board reporting'
  ],
  'pension-insurance-liquidity-policy': [
    'policy', 'forecast', 'benefit', 'waterfall', 'liquidity and cash flow', 'collateral',
    'recapitalization', 'trustee', 'escalation', 'claims-paying', 'liquidity policy',
    'cash flow policy', 'pension fund', 'insurance company', 'ldi', 'alm', 'operating liquidity',
    'contingency planning', 'escalation thresholds', 'rebalancing hierarchy', 'variance review',
    'claims paying capacity'
  ],
  'geopolitical-rebalancing-iran-risk': [
    'iran', 'strike', 'geopolitical', 'conflict', 'war', 'bombing', 'cash', 'tilt',
    'rebalance', 'venture', 'trim', 'oil', 'energy', 'iran strike', 'middle east',
    'geopolitical rebalancing', 'raise cash', 'secondary market', 'venture allocation',
    'buyout rebalancing', 'private credit anchor', 'real estate rotation', 'pacing adjustment',
    'gulf', 'sovereign wealth'
  ],
  'family-office-operating-manual': [
    'family office', 'operating manual', 'green regime', 'yellow regime', 'red regime',
    'denominator', 'unfunded', 'recycle', 'rebalance', 'private capital operating manual',
    'decision rules', 'denominator effect', 'pacing budget', 'portfolio segmentation',
    'investment committee requirements', 'gp-led', 'continuation vehicle'
  ],
  'market-conditions-playbook': [
    'market condition', 'playbook', 'dislocation', 'denominator effect', 'dry powder',
    'pacing', 'gp-led', 'secondary market', 'nav loan', 're-ups', 'market conditions playbook',
    'playbook grid', 'cost of capital', 'discount rates', 'earnings downturn', 'recession',
    'stagflation', 'credit conditions', 'leverage availability', 'regulatory changes',
    'cold fundraising', 'secular tech shift'
  ],
  'liability-aware-operating-manuals': [
    'pension', 'insurance', 'liability', 'alm', 'ldi', 'yield', 'duration', 'regulatory capital',
    'solvency', 'funded status', 'general account', 'liability-aware portfolio',
    'asset-liability management', 'liability-driven investing', 'duration gap', 'funded ratio',
    'naic solvency', 'claims payments', 'pension trustees', 'insurance investment committees',
    'rebalancing hierarchy'
  ],
  'gp-multiasset-continuation-fund': [
    'continuation fund', 'continuation vehicle', 'gp-led', 'multi-asset', 'rollover', 'rollover election', 
    'management fee', 'carried interest', 'hurdle', 'preferred return', 'waterfall', 'term sheet', 'macv'
  ],
  'nyppex-midyear-2026-continuation-funds': [
    'nyppex', 'midyear', 'continuation fund', 'continuation funds', 'pricing trends',
    'secondary pricing', 'secondary price trends', '2026 nyppex', 'nyppex 2026'
  ],
  'evercore-h1-2026-secondary-market-review': [
    'evercore', 'h1 2026', 'secondary market review', 'evercore volume', 'secondary volume',
    'gp-led volume', 'lp-led volume', '121bn', '65bn', 'market review'
  ],
  'bain-pe-midyear-2026': [
    'bain', 'bain 2026', 'bain report', 'bain midyear', 'pe midyear',
    'private equity outlook 2026', 'fundraising trends', 'deal volume 2026', 'exit activity'
  ],
  'debevoise-pe-midyear-outlook-2026': [
    'debevoise', 'debevoise 2026', 'legal outlook', 'pe regulatory outlook',
    'fund compliance', 'gp obligations 2026', 'private equity legal', 'regulatory trends'
  ],
  'mckinsey-global-private-markets-2026': [
    'mckinsey', 'mckinsey 2026', 'mckinsey private markets', 'global private markets',
    'aum growth', 'private credit growth', 'private market trends', 'private markets report'
  ],
  'mercer-continuation-vehicles-2025': [
    'mercer', 'mercer continuation', 'mercer 2025', 'continuation vehicle analysis',
    'lp rollover decision', 'gp-led structuring', 'mercer pe', 'pe continuation vehicles'
  ],
  'morgan-stanley-pe-2026': [
    'morgan stanley', 'morgan stanley pe', 'morgan stanley 2026',
    'pe market outlook', 'private equity valuations 2026', 'morgan stanley report'
  ],
  'ssc-secondaries-liquidity-2026': [
    'ss&c', 'ssc', 'ss c', 'ss&c secondaries', 'secondary liquidity',
    'liquidity solutions 2026', 'lp liquidity options', 'engineering liquidity',
    'secondaries liquidity', 'private equity wire'
  ],
  'continuation-fund-pricing-formula': [
    'continuation fund', 'continuation vehicle', 'gp-led', 'gp led', 'cv offer', 'cv pricing',
    'cv election', 'roll over', 'roll or take cash', 'take cash', 'fairness opinion',
    'gp commitment', 'secondary buyer conviction', 'lp election', 'continuation fund price',
    'cv fairness', 'gp-led pricing', 'gp led secondary pricing'
  ],
  'lpac-memo-template': [
    'lpac memo', 'lpac template', 'lp advisory committee', 'continuation vehicle memo',
    'cv memo', 'lp memo', 'lpac approval', 'roll vs sell memo', 'lpac document',
    'lpac letter', 'lpac vote', 'continuation fund memo'
  ],
  'cfo-story': [
    'cfo', 'collateralized fund obligation', 'sabrina cfo', '1.5 billion', 'raise capital', 'cfo story'
  ],
  'lp-objectives-constraints': [
    'objective', 'constraint', 'liquidity', 'minimum annual return', 'quarterly distribution', 'overweight', 'venture', 'holding period'
  ],
  'ai-conviction-scores': [
    'conviction', 'score', 'implied annual return', 'investment multiple', 'holding period', 'adjusted projection'
  ],
  'warrant-pricing': [
    'warrant', 'black scholes', 'warrant price', 'warrant pricing', 'volatility', 'exercise price', 'lg allen estimated', 'strike price'
  ],
  'private-company-pricing': [
    'private company', 'liquidation preference', 'preferred', 'common stock', 'exit scenario', 'payout', 'cap table', 'private company securities'
  ],
};

const expandedKeywordsMap = {
  'family-office-stress-tests': [
    ...legacyKeywordsMap['family-office-stress-tests'],
    'underwater', 'sell off', 'fire sale', 'worst case', 'shock', 'forced sale',
    'liquidity crisis', 'margin call scenario', 'scenario planning'
  ],
  'pension-insurance-liquidity-policy': [
    ...legacyKeywordsMap['pension-insurance-liquidity-policy'],
    'underfunded', 'defined benefit', 'db plan', 'annuity', 'benefit payment',
    'actuarial', 'funded ratio', 'solvency', 'pension shortfall'
  ],
  'geopolitical-rebalancing-iran-risk': [
    ...legacyKeywordsMap['geopolitical-rebalancing-iran-risk'],
    'war', 'attack', 'military conflict', 'risk of war', 'sanctions',
    'sell stake', 'raise cash quickly', 'middle east crisis'
  ],
  'family-office-operating-manual': [
    ...legacyKeywordsMap['family-office-operating-manual'],
    'family wealth', 'private capital rules', 'investment framework',
    'portfolio rules', 'allocation policy', 'red flag', 'yellow flag'
  ],
  'market-conditions-playbook': [
    ...legacyKeywordsMap['market-conditions-playbook'],
    'sell a fund stake', 'sell lp interest', 'dry powder deployment',
    'commit capital', 'pacing strategy', 'fundraising environment', 'stagflation'
  ],
  'liability-aware-operating-manuals': [
    ...legacyKeywordsMap['liability-aware-operating-manuals'],
    'pension fund', 'insurance portfolio', 'duration matching',
    'underwater', 'claim payments', 'capital charge', 'regulatory capital'
  ],
  'gp-multiasset-continuation-fund': [
    ...legacyKeywordsMap['gp-multiasset-continuation-fund'],
    'gp led secondary', 'secondary process', 'fairness opinion', 'blended portfolio value'
  ],
  'nyppex-midyear-2026-continuation-funds': [
    ...legacyKeywordsMap['nyppex-midyear-2026-continuation-funds'],
    'nyppex report', '2026 pricing', 'continuation fund pricing'
  ],
  'evercore-h1-2026-secondary-market-review': [
    ...legacyKeywordsMap['evercore-h1-2026-secondary-market-review'],
    'evercore report', 'secondary market volume', 'h1 2026 volume'
  ],
  'bain-pe-midyear-2026': [
    ...legacyKeywordsMap['bain-pe-midyear-2026'],
    'bain private equity', 'pe deal activity', 'buyout exits', 'pe fundraising environment'
  ],
  'debevoise-pe-midyear-outlook-2026': [
    ...legacyKeywordsMap['debevoise-pe-midyear-outlook-2026'],
    'lp rights', 'gp conflicts', 'fund governance', 'sec enforcement', 'private equity law'
  ],
  'mckinsey-global-private-markets-2026': [
    ...legacyKeywordsMap['mckinsey-global-private-markets-2026'],
    'private equity aum', 'private credit aum', 'infrastructure growth', 'real estate private markets'
  ],
  'mercer-continuation-vehicles-2025': [
    ...legacyKeywordsMap['mercer-continuation-vehicles-2025'],
    'continuation fund lp perspective', 'gp-led transaction', 'lp sell or roll', 'secondary gp-led'
  ],
  'morgan-stanley-pe-2026': [
    ...legacyKeywordsMap['morgan-stanley-pe-2026'],
    'pe recovery', 'buyout valuations', 'pe deal pipeline', 'pe returns 2026'
  ],
  'ssc-secondaries-liquidity-2026': [
    ...legacyKeywordsMap['ssc-secondaries-liquidity-2026'],
    'secondary market engineering', 'lp secondary strategy', 'secondaries volume 2026',
    'liquidity 2026', 'ss c', 'ssc report'
  ],
  'continuation-fund-pricing-formula': [
    ...legacyKeywordsMap['continuation-fund-pricing-formula'],
    'continuation fund scoring', 'gp-led fairness', 'cv score', 'roll or sell',
    'continuation fund formula', 'gp alignment continuation', 'gp skin in the game',
    'roll over or take cash', 'accept cash', 'rollover election'
  ],
  'lpac-memo-template': [
    ...legacyKeywordsMap['lpac-memo-template'],
    'produce lpac memo', 'draft lpac memo', 'create lpac memo', 'write lpac memo',
    'generate lpac memo', 'lpac memo outline', 'continuation vehicle lpac',
    'lp advisory memo', 'generate memo', 'draft memo', 'lp memo template'
  ],
  'fund-risk-profiles': [
    'risk profile', 'target return', 'primary driver', 'irr', 'risk return',
    'buyout risk', 'venture risk', 'private credit risk', 'real estate risk',
    'hedge fund risk', 'natural resources risk', 'strategy profile',
    'fund risk', 'return profile', 'risk analysis', 'risk and return',
    'price', 'pricing', 'secondary price', 'median price', 'estimate',
    'buyout', 'venture', 'growth equity', 'private credit', 'real estate',
    'hedge fund', 'natural resources', 'secondaries', 'distressed'
  ],
  'gp-eval-fundsxp': [
    'continuation fund terms', 'gp-led process', 'gp continuation fund evaluation', 
    'continuation fund extension', 'continuation fund management fee', 'redemption options', 
    'continuation fund setup', 'continuation fund strategy'
  ],
  'gp-eval-perplexity': [
    'multi-asset continuation vehicle', 'macv', 'macv terms', 'macv pricing',
    'multi asset cv', 'gp roll', 'roll vs cash option', 'macv structuring',
    'mixed quality portfolio continuation', 'macv governance', 'macv fee'
  ],
  'gp-proposed-continuation-fund': [
    'gp proposed continuation fund', 'continuation fund proposition', 
    'continuation fund evaluation guide', 'continuation fund proposal'
  ],
  'gp-carried-interest-balance': [
    'carried interest', 'carry balance', 'gp carry rollover', 
    'carry crystallization', 'continuation fund carry', 'crystallized carry'
  ],
  'gp-commitment-amount': [
    'gp commitment', 'gp alignment', 'continuation fund gp commitment', 
    'skin in the game', 'gp commit amount'
  ],
  'cfo-story': [
    ...legacyKeywordsMap['cfo-story'],
    '1.5b cfo'
  ],
  'lp-objectives-constraints': [
    ...legacyKeywordsMap['lp-objectives-constraints'],
    'take cash', 'lp rules'
  ],
  'ai-conviction-scores': [
    ...legacyKeywordsMap['ai-conviction-scores'],
    'cagr', 'pass fail recommendation'
  ],
  'warrant-pricing': [
    ...legacyKeywordsMap['warrant-pricing'],
    'sensitivity analysis'
  ],
  'private-company-pricing': [
    ...legacyKeywordsMap['private-company-pricing'],
    'preferred a', 'preferred b', 'series a'
  ]
};

// Standard text normalization mapping for punctuation, hyphens, and multi-spaces
function normalizeText(text) {
  if (!text) return '';
  return text
    .toLowerCase()
    .replace(/[.,\/#!$%\^&\*;:{}=\-_`~()?"']/g, ' ') // Replace punctuation with space
    .replace(/\s+/g, ' ')                           // Collapse multiple spaces
    .trim();
}

let cachedDocs = null;

export function loadKnowledgeDocs(useCache = true) {
  if (!useCache) {
    cachedDocs = null;
  }
  if (useCache && cachedDocs) {
    return cachedDocs;
  }

  const parsed = [...KNOWLEDGE_DOCS];

  if (useCache) {
    cachedDocs = parsed;
  }
  return parsed;
}

export function extractRelevantSnippets(content, queryWords) {
  const lines = content.split(/\r?\n/).map(line => line.trim()).filter(line => line.length > 0);
  if (lines.length <= 50) return content;

  // Group lines into chunks (3 lines per chunk) to preserve context around matches
  const chunkSize = 3;
  const chunks = [];
  for (let i = 0; i < lines.length; i += chunkSize) {
    chunks.push(lines.slice(i, i + chunkSize).join('\n'));
  }

  const scored = chunks.map(chunk => {
    const normChunk = normalizeText(chunk);
    const matches = queryWords.filter(w => normChunk.includes(w)).length;
    return { chunk, score: matches };
  });

  const topChunks = scored
    .filter(sc => sc.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 2)
    .map(sc => sc.chunk);

  return topChunks.length > 0
    ? topChunks.join('\n\n...\n\n')
    : chunks.slice(0, 2).join('\n\n...\n\n');
}

function selectKnowledgeDocsKeywordFallback(normalizedQuery, ragConfig = {}) {
  const allDocs = loadKnowledgeDocs();
  const queryWords = normalizedQuery.split(' ').filter(w => w.length > 2);
  const matched = [];

  for (const doc of allDocs) {
    const docId = doc.id;
    const keywords = expandedKeywordsMap[docId] || [
      ...(doc.title ? [doc.title.toLowerCase()] : []),
      ...(doc.category ? [doc.category.toLowerCase()] : []),
      ...(doc.topic_tags || [])
    ];

    const isMatch = keywords.some(kw => normalizedQuery.includes(normalizeText(kw)));
    if (isMatch) {
      const content = ragConfig.snippets !== false ? extractRelevantSnippets(doc.content, queryWords) : doc.content;
      matched.push({ ...doc, content });
    }
  }

  return matched.slice(0, ragConfig.matchCount || 5);
}

export async function selectKnowledgeDocs(query, ragConfig = {}) {
  const normalizedQuery = normalizeText(query);
  if (!normalizedQuery) return [];

  const activeOpenAiKey = getEnv('OPENAI_API_KEY');
  if (!activeOpenAiKey) {
    return selectKnowledgeDocsKeywordFallback(normalizedQuery, ragConfig);
  }

  const matchThreshold = ragConfig.matchThreshold ?? 0.20;
  const matchCount     = ragConfig.matchCount     ?? 5;
  const useSnippets    = ragConfig.snippets !== false;

  try {
    // 1. Generate query embedding via OpenAI
    const res = await fetch('https://api.openai.com/v1/embeddings', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${activeOpenAiKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        input: normalizedQuery,
        model: 'text-embedding-3-small'
      })
    });

    if (!res.ok) {
      return selectKnowledgeDocsKeywordFallback(normalizedQuery, ragConfig);
    }

    const embeddingData = await res.json();
    const queryEmbedding = embeddingData.data?.[0]?.embedding;
    if (!queryEmbedding) {
      return selectKnowledgeDocsKeywordFallback(normalizedQuery, ragConfig);
    }

    if (!supabase) {
      const supabaseUrl = getEnv('VITE_SUPABASE_URL');
      const supabaseKey = getEnv('VITE_SUPABASE_PUBLISHABLE_KEY');
      if (supabaseUrl && supabaseKey) {
        supabase = createClient(supabaseUrl, supabaseKey);
      }
    }

    if (!supabase) {
      return selectKnowledgeDocsKeywordFallback(normalizedQuery, ragConfig);
    }

    // 2. Vector search via Supabase pgvector RPC
    const { data: scored, error } = await supabase.rpc('match_documents', {
      query_embedding: queryEmbedding,
      match_threshold: matchThreshold,
      match_count: matchCount,
    });

    if (error || !scored || scored.length === 0) {
      return selectKnowledgeDocsKeywordFallback(normalizedQuery, ragConfig);
    }

    // 3. Apply snippet extraction
    const ALLOWED_SHORT_TERMS = new Set(['gp', 'lp', 'vc', 'pe', 'alm', 'ldi', 'dpi', 'nav', 'rpi', 'ipo']);
    const queryWords = normalizedQuery.split(' ').filter(w =>
      w.length > 2 || ALLOWED_SHORT_TERMS.has(w)
    );

    const formattedScored = scored.map(doc => ({
      ...doc,
      content: useSnippets ? extractRelevantSnippets(doc.content, queryWords) : doc.content
    }));

    const localMatches = selectKnowledgeDocsKeywordFallback(normalizedQuery, ragConfig);
    const combined = [...formattedScored];
    for (const localDoc of localMatches) {
      if (!combined.some(d => d.id === localDoc.id || d.title === localDoc.title)) {
        combined.push(localDoc);
      }
    }

    return combined;
  } catch (err) {
    return selectKnowledgeDocsKeywordFallback(normalizedQuery, ragConfig);
  }
}
