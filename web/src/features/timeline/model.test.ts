import { describe, expect, it } from 'vitest';
import type { TreeEdgeRow, TreeNodeRow } from '../../lib/types';
import { buildTimeline, parseTimeWindow } from './model';

function node(over: Partial<TreeNodeRow> & { id: string; name: string }): TreeNodeRow {
  return {
    kind: 'company',
    country_code: 'US',
    founded_date: null,
    founded_precision: 'unknown',
    depth: 0,
    is_root: true,
    child_count: 0,
    parent_count: 0,
    ...over,
  };
}

function edge(over: Partial<TreeEdgeRow> & { parent_org_id: string; child_org_id: string }): TreeEdgeRow {
  return {
    fact_id: `f-${over.parent_org_id}-${over.child_org_id}`,
    predicate_code: 'split_from',
    relation_date: null,
    start_precision: 'year',
    end_date: null,
    end_precision: 'unknown',
    qualifier: 'exact',
    amount: null,
    ...over,
  };
}

const A = node({ id: 'a', name: 'Alpha', founded_date: '1986-01-01', founded_precision: 'year' });
const B = node({ id: 'b', name: 'Beta', founded_date: '1992-01-01', founded_precision: 'year' });
const C = node({ id: 'c', name: 'Gamma', founded_date: '2001-03-01', founded_precision: 'month' });
const D = node({ id: 'd', name: 'Delta', founded_date: '2010-01-01', founded_precision: 'year' });
const ISOLATED = node({ id: 'e', name: 'Echo', founded_date: '1970-01-01', founded_precision: 'year' });
const UNDATED = node({ id: 'f', name: 'Foxtrot' });

describe('buildTimeline', () => {
  it('groups connected components into episodes and renders isolated orgs', () => {
    const t = buildTimeline(
      {
        nodes: [A, B, C, D, ISOLATED, UNDATED],
        edges: [edge({ parent_org_id: 'a', child_org_id: 'b' }), edge({ parent_org_id: 'c', child_org_id: 'd' })],
      },
      null,
    );
    expect(t.episodes.map((e) => e.orgs.map((o) => o.name))).toEqual([
      ['Alpha', 'Beta'],
      ['Gamma', 'Delta'],
    ]);
    expect(t.isolated.map((o) => o.name)).toEqual(['Echo']);
    expect(t.undated.map((o) => o.name)).toEqual(['Foxtrot']);
  });

  it('renders a year-precision founding date as a full-year band and a range wider', () => {
    const ranged = node({ id: 'r', name: 'Range', founded_date: '1992-01-01', founded_precision: 'year' });
    const t = buildTimeline(
      {
        nodes: [A, ranged],
        edges: [
          edge({
            parent_org_id: 'a',
            child_org_id: 'r',
            relation_date: '1992-01-01',
            end_date: '2004-01-01',
            end_precision: 'year',
          }),
        ],
      },
      null,
    );
    const [alpha, range] = t.episodes[0].orgs;
    expect(alpha).toMatchObject({ startYear: 1986, endYear: 1986, ranged: false });
    expect(range).toMatchObject({ startYear: 1992, endYear: 1992, ranged: false });
    // the multi-year range is an event span, not a founding span
    expect(t.episodes[0].events[0]).toMatchObject({ from: 1992, to: 2004 });
  });

  it('filters by the time window: founding year or a relation date inside it', () => {
    // A (1986) and B (1992) are both kept by the 2016 relation they share; Golf
    // (1950, no dated edge) falls outside 2015–2024 and disappears.
    const golf = node({ id: 'g', name: 'Golf', founded_date: '1950-01-01', founded_precision: 'year' });
    const linked = edge({ parent_org_id: 'b', child_org_id: 'a', relation_date: '2016-01-01' });
    const t = buildTimeline({ nodes: [A, B, golf], edges: [linked] }, { from: 2015, to: 2024 });
    expect(t.episodes.map((e) => e.orgs.map((o) => o.name))).toEqual([['Alpha', 'Beta']]);
    expect(t.isolated).toEqual([]);
    expect(t.emptyWindow).toBe(false);
  });

  it('reports an empty window instead of inventing rows', () => {
    const t = buildTimeline(
      { nodes: [A, B], edges: [edge({ parent_org_id: 'a', child_org_id: 'b' })] },
      { from: 1900, to: 1901 },
    );
    expect(t.episodes).toEqual([]);
    expect(t.isolated).toEqual([]);
    expect(t.emptyWindow).toBe(true);
  });

  it('sorts episodes by their earliest start year', () => {
    const t = buildTimeline(
      {
        nodes: [D, A, C, B],
        edges: [edge({ parent_org_id: 'c', child_org_id: 'd' }), edge({ parent_org_id: 'a', child_org_id: 'b' })],
      },
      null,
    );
    expect(t.episodes.map((e) => e.startYear)).toEqual([1986, 2001]);
  });

  it('keeps undated orgs out of the timeline and never invents a position', () => {
    const t = buildTimeline({ nodes: [A, UNDATED], edges: [edge({ parent_org_id: 'a', child_org_id: 'f' })] }, null);
    expect(t.episodes).toEqual([]);
    expect(t.isolated.map((o) => o.id)).toEqual(['a']);
    expect(t.undated.map((o) => o.id)).toEqual(['f']);
  });
});

describe('parseTimeWindow', () => {
  it('parses a single year and a range, normalising order', () => {
    expect(parseTimeWindow('2015')).toEqual({ from: 2015, to: 2015 });
    expect(parseTimeWindow('2015-2024')).toEqual({ from: 2015, to: 2024 });
    expect(parseTimeWindow('2024-2015')).toEqual({ from: 2015, to: 2024 });
    expect(parseTimeWindow(null)).toBeNull();
    expect(parseTimeWindow('20-20')).toBeNull();
  });
});
