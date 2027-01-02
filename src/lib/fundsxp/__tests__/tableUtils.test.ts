import { describe, it, expect } from 'vitest';
import { repairMarkdownTables, jsonToTable } from '../client/tableUtils';

describe('repairMarkdownTables', () => {
  it('should add missing leading and trailing pipes to a table', () => {
    const malformed = `Here is a table:
Header 1 | Header 2
--- | ---
Value 1 | Value 2`;
    
    const repaired = repairMarkdownTables(malformed);
    const lines = repaired.split('\n');
    
    expect(lines[0]).toBe('Here is a table:'); // Should ignore non-table lines
    expect(lines[1]).toBe('| Header 1 | Header 2 |');
    expect(lines[2]).toBe('| --- | --- |');
    expect(lines[3]).toBe('| Value 1 | Value 2 |');
  });

  it('should ignore regular sentences with pipes', () => {
    const text = `Please choose option A | B.`;
    const repaired = repairMarkdownTables(text);
    expect(repaired).toBe(text);
  });

  it('should not duplicate pipes if they already exist', () => {
    const goodTable = `| H1 | H2 |
|---|---|
| V1 | V2 |`;
    
    const repaired = repairMarkdownTables(goodTable);
    expect(repaired).toBe(goodTable);
  });

  it('should fix asymmetric tables', () => {
    const asymmetric = `H1 | H2 |
|---|---|
| V1 | V2`;
    
    const repaired = repairMarkdownTables(asymmetric);
    const lines = repaired.split('\n');
    
    expect(lines[0]).toBe('| H1 | H2 |');
    expect(lines[1]).toBe('|---|---|');
    expect(lines[2]).toBe('| V1 | V2 |');
  });
});

describe('jsonToTable', () => {
  it('reads an array of flat objects and keeps 0 as "0"', () => {
    expect(jsonToTable([{ Fund: 'Fund 1', Proceeds: 0 }, { Fund: 'Fund 2', Proceeds: 2.55 }]))
      .toEqual({ headers: ['Fund', 'Proceeds'], rows: [['Fund 1', '0'], ['Fund 2', '2.55']] });
  });

  it('reads a { title, headers, rows } object', () => {
    expect(jsonToTable({ title: 'T', headers: ['Fund', 'Weight'], rows: [['Fund 6', 12.3]] }))
      .toEqual({ headers: ['Fund', 'Weight'], rows: [['Fund 6', '12.3']] });
  });

  it('reads an array of arrays with a header row', () => {
    expect(jsonToTable([['Fund', 'Weight'], ['Fund 6', 12.3]]))
      .toEqual({ headers: ['Fund', 'Weight'], rows: [['Fund 6', '12.3']] });
  });

  it('returns null for JSON that is not a table', () => {
    expect(jsonToTable(['a', 'b'])).toBeNull();
    expect(jsonToTable({ a: 1 })).toBeNull();
  });
});
