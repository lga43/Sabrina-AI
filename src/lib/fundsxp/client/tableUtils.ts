export const repairMarkdownTables = (text: string): string => {
  const lines = text.split('\n');
  let inTableContext = false;
  
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (line.includes('|')) {
      const prev = i > 0 ? lines[i-1].trim() : '';
      const next = i < lines.length - 1 ? lines[i+1].trim() : '';
      const isSeparator = (s: string) => /^[|\-\s:]+$/.test(s) && s.includes('|') && s.includes('-');
      
      let isTableLine = false;
      if (isSeparator(line) || isSeparator(prev) || isSeparator(next)) {
        isTableLine = true;
        inTableContext = true;
      } else if (inTableContext) {
        isTableLine = true;
      }

      if (isTableLine) {
        const leadingSpaceMatch = lines[i].match(/^\s*/);
        const leadingSpace = leadingSpaceMatch ? leadingSpaceMatch[0] : '';
        
        let repaired = line;
        if (!repaired.startsWith('|')) repaired = '| ' + repaired;
        if (!repaired.endsWith('|')) repaired = repaired + ' |';
        // Deduplicate double pipes at the edges just in case
        repaired = repaired.replace(/^\|\|/, '|').replace(/\|\|$/, '|');
        lines[i] = leadingSpace + repaired;
      }
    } else {
      inTableContext = false;
    }
  }
  return lines.join('\n');
};

/**
 * Turns a ```json table block into header + rows. The system prompt asks for an array of flat
 * objects, but the model also writes { title, headers, rows } objects or arrays of arrays; those
 * used to render as raw JSON. Returns null for anything that is not a table.
 */
export const jsonToTable = (data: unknown): { headers: string[]; rows: string[][] } | null => {
  const cell = (v: unknown) => (v === null || v === undefined ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v));
  if (Array.isArray(data) && data.length > 0) {
    if (data.every((r) => r && typeof r === 'object' && !Array.isArray(r))) {
      const headers = [...new Set(data.flatMap((r) => Object.keys(r as Record<string, unknown>)))];
      return { headers, rows: data.map((r) => headers.map((h) => cell((r as Record<string, unknown>)[h]))) };
    }
    if (data.every(Array.isArray) && data.length > 1) {
      const [head, ...body] = data as unknown[][];
      return { headers: head.map(cell), rows: body.map((r) => r.map(cell)) };
    }
    return null;
  }
  if (data && typeof data === 'object') {
    const o = data as Record<string, unknown>;
    const rows = o.rows ?? o.data;
    if (Array.isArray(o.headers) && Array.isArray(rows)) {
      const headers = (o.headers as unknown[]).map(cell);
      return {
        headers,
        rows: (rows as unknown[]).map((r) => (Array.isArray(r) ? r.map(cell) : headers.map((h) => cell((r as Record<string, unknown>)?.[h])))),
      };
    }
    if (Array.isArray(rows)) return jsonToTable(rows);
  }
  return null;
};
