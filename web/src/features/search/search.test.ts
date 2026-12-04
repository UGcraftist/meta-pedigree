import { describe, expect, it } from 'vitest';
import type { TreeNodeRow } from '../../lib/types';
import { applyFilters, buildFacets, groupHits, missingCounts, parseFilters, type OrgFacet } from './model';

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
  ['b', { certainties: new Set(['circa']), anyNoSource: false, anySourced: true }],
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

  it('accepts every schema certainty value and rejects a guessed one', () => {
    for (const value of ['exact', 'circa', 'before', 'after', 'between', 'unknown']) {
      expect(parseFilters(`confidence:${value}`).state.confidence).toBe(value);
    }
    expect(parseFilters('confidence:approximate').state.confidence).toBeNull();
  });

  it('does not apply a fact axis before the facets have loaded', () => {
    // undefined = still loading: the axis is ignored rather than excluding all.
    expect(applyFilters(NODES, parseFilters('confidence:exact').state, undefined)).toHaveLength(2);
    // a loaded empty map is authoritative: no facet means no match.
    expect(applyFilters(NODES, parseFilters('confidence:exact').state, new Map())).toEqual([]);
  });
});

describe('facets and grouping helpers', () => {
  it('builds the facet map from facts rows (no_source column, not an embed)', () => {
    const facets = buildFacets([
      { subject_id: 'a', certainty: 'exact', no_source: false },
      { subject_id: 'a', certainty: 'circa', no_source: true },
      { subject_id: 'b', certainty: 'unknown', no_source: true },
    ]);
    expect(facets.get('a')).toEqual({ certainties: new Set(['exact', 'circa']), anyNoSource: true, anySourced: true });
    expect(facets.get('b')).toEqual({ certainties: new Set(['unknown']), anyNoSource: true, anySourced: false });
  });

  it('groups hits into orgs and persons', () => {
    const grouped = groupHits([
      { entity_kind: 'org', name: 'A' },
      { entity_kind: 'person', name: 'B' },
      { entity_kind: 'org', name: 'C' },
    ]);
    expect(grouped.orgs.map((hit) => hit.name)).toEqual(['A', 'C']);
    expect(grouped.persons.map((hit) => hit.name)).toEqual(['B']);
  });
});
