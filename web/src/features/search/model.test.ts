import { describe, expect, it } from 'vitest';
import type { TreeNodeRow } from '../../lib/types';
import { applyFilters, applyToTree, composeFilters, missingCounts, parseFilters, timeFilterValue } from './model';

function node(over: Partial<TreeNodeRow> & { id: string }): TreeNodeRow {
  return {
    name: over.id,
    kind: 'company',
    country_code: 'US',
    founded_date: '1986-01-01',
    founded_precision: 'year',
    depth: 0,
    is_root: true,
    child_count: 0,
    parent_count: 0,
    ...over,
  };
}

const NODES = [
  node({ id: 'a', country_code: 'US', kind: 'company', founded_date: '1986-01-01' }),
  node({ id: 'b', country_code: 'CN', kind: 'lab', founded_date: '2001-01-01' }),
  node({ id: 'c', country_code: 'US', kind: 'company', founded_date: null, founded_precision: 'unknown' }),
  node({ id: 'd', country_code: null, kind: 'other', founded_date: '2010-01-01' }),
];

describe('parseFilters', () => {
  it('accepts the three org axes and keeps author order (never sorts)', () => {
    const parsed = parseFilters('kind:lab,time:2000-2024,region:cn');
    expect(parsed.state).toEqual({
      time: { from: 2000, to: 2024 },
      region: 'CN',
      kind: 'lab',
      confidence: null,
      source: null,
    });
    expect(parsed.normalized).toBe('kind:lab,time:2000-2024,region:cn');
    expect(parsed.notices).toEqual([]);
  });

  it('drops unknown axes/values with a notice instead of applying them', () => {
    const parsed = parseFilters('kind:unicorn,region:U,confidence:high,time:20-20');
    expect(parsed.state).toEqual({ time: null, region: null, kind: null, confidence: null, source: null });
    expect(parsed.normalized).toBeNull();
    expect(parsed.notices.join(' ')).toContain('unicorn');
    expect(parsed.notices.join(' ')).toContain('不是国家/地区代码');
    expect(parsed.notices.join(' ')).toContain('high');
    expect(parsed.notices.join(' ')).toContain('年份');
  });

  it('dedupes a repeated axis in place and keeps the last value', () => {
    const parsed = parseFilters('kind:lab,kind:company,region:US');
    expect(parsed.state.kind).toBe('company');
    expect(parsed.normalized).toBe('kind:company,region:US');
    expect(parsed.notices.join(' ')).toContain('多次');
  });

  it('normalises a reversed year range and a single year', () => {
    expect(parseFilters('time:2024-2000').state.time).toEqual({ from: 2000, to: 2024 });
    expect(parseFilters('time:2015').state.time).toEqual({ from: 2015, to: 2015 });
  });

  it('rejects a token with more than two year segments', () => {
    const parsed = parseFilters('time:2020-2024-2030');
    expect(parsed.state.time).toBeNull();
    expect(parsed.normalized).toBeNull();
    expect(parsed.notices.join(' ')).toContain('年份');
  });

  it('handles empty and null input', () => {
    expect(parseFilters(null)).toEqual({
      state: { time: null, region: null, kind: null, confidence: null, source: null },
      normalized: null,
      notices: [],
    });
    expect(parseFilters('')).toEqual({
      state: { time: null, region: null, kind: null, confidence: null, source: null },
      normalized: null,
      notices: [],
    });
  });
});

describe('applyFilters', () => {
  it('combines the axes and an unknown founded year fails a time filter', () => {
    const state = parseFilters('region:US,kind:company').state;
    expect(applyFilters(NODES, state).map((n) => n.id)).toEqual(['a', 'c']);
    expect(applyFilters(NODES, parseFilters('time:2000-2024').state).map((n) => n.id)).toEqual(['b', 'd']);
    expect(applyFilters(NODES, parseFilters('region:US,time:2000-2024').state)).toEqual([]);
  });
});

describe('composeFilters (no-op Apply keeps author order)', () => {
  it('replaces values in place and appends new axes', () => {
    expect(
      composeFilters('kind:lab,region:US', { time: null, region: 'CN', kind: 'lab', confidence: null, source: null }),
    ).toBe('kind:lab,region:CN');
    expect(
      composeFilters('region:US,kind:lab', {
        time: '2000-2024',
        region: 'US',
        kind: 'lab',
        confidence: null,
        source: null,
      }),
    ).toBe('region:US,kind:lab,time:2000-2024');
    expect(composeFilters(null, { time: null, region: null, kind: null, confidence: null, source: null })).toBeNull();
  });
});

describe('applyToTree', () => {
  it('keeps only edges whose both ends survived', () => {
    const edges = [
      { parent_org_id: 'a', child_org_id: 'b' },
      { parent_org_id: 'c', child_org_id: 'd' },
    ];
    const tree = applyToTree(NODES, edges, parseFilters('region:US').state);
    expect(tree.nodes.map((node) => node.id)).toEqual(['a', 'c']);
    expect(tree.edges).toEqual([]);
  });
});

describe('missingCounts', () => {
  it('always reports a number, including zero (never conflated with none)', () => {
    expect(missingCounts(NODES)).toEqual({ time: 1, region: 1, kind: 0, confidence: 0, source: 0 });
    expect(missingCounts([NODES[0]])).toEqual({ time: 0, region: 0, kind: 0, confidence: 0, source: 0 });
  });
});

describe('timeFilterValue', () => {
  it('builds the URL value from the two inputs and normalises order', () => {
    expect(timeFilterValue('1980', '2000')).toBe('1980-2000');
    expect(timeFilterValue('2000', '1980')).toBe('1980-2000');
    expect(timeFilterValue('2015', '')).toBe('2015');
    expect(timeFilterValue('', '')).toBeNull();
    expect(timeFilterValue('20', '20')).toBeNull();
  });
});
