import { describe, expect, it } from 'vitest';
import type { TreeNodeRow } from '../../lib/types';
import { applyFilters, missingCounts, parseFilters, type OrgFacet } from './model';

function node(id: string): TreeNodeRow {
  return {
    id,
    name: id,
    kind: 'company',
    country_code: 'US',
    founded_date: '1986-01-01',
    founded_precision: 'year',
    depth: 0,
    is_root: true,
    child_count: 0,
    parent_count: 0,
  };
}

const NODES = [node('a'), node('b')];
const FACETS = new Map<string, OrgFacet>([
  ['a', { certainties: new Set(['exact']), anyNoSource: true, anySourced: false }],
  ['b', { certainties: new Set(['approximate']), anyNoSource: false, anySourced: true }],
]);

describe('fact-derived axes (T-013b)', () => {
  it('parses confidence and source', () => {
    const parsed = parseFilters('confidence:exact,source:none');
    expect(parsed.state.confidence).toBe('exact');
    expect(parsed.state.source).toBe('none');
    expect(parsed.normalized).toBe('confidence:exact,source:none');
  });

  it('filters by certainty and provenance, and cannot match an org with no facts', () => {
    expect(applyFilters(NODES, parseFilters('confidence:exact').state, FACETS).map((n) => n.id)).toEqual(['a']);
    expect(applyFilters(NODES, parseFilters('source:some').state, FACETS).map((n) => n.id)).toEqual(['b']);
    expect(applyFilters(NODES, parseFilters('source:none').state, FACETS).map((n) => n.id)).toEqual(['a']);
    expect(applyFilters([node('c')], parseFilters('confidence:exact').state, FACETS)).toEqual([]);
  });

  it('reports fact-missing counts separately from zero', () => {
    expect(missingCounts([node('a'), node('c')], FACETS)).toMatchObject({ confidence: 1, source: 1 });
  });
});
