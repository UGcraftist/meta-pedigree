import { describe, expect, it } from 'vitest';
import type { TreeEdgeRow, TreeNodeRow } from '../../lib/types';
import { buildTimeline, orgBandLabel, orgBandYears, parseTimeWindow, yearTag } from './model';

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

  it('anchors an org band to founding and relation years, not founding alone (CR-013 §2)', () => {
    // Range keeps a 1992 relation that ends 2004; the founding year alone would
    // make the band a point, so the relation range must widen it.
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
    // Alpha is an end of the 1992–2004 relation too, so its anchor extends to 2004.
    expect(alpha).toMatchObject({ startYear: 1986, endYear: 2004 });
    // founding 1992 + relation 1992–2004 → anchor band 1992–2004
    expect(range).toMatchObject({ startYear: 1992, endYear: 2004 });
    expect(orgBandYears(range)).toEqual({ from: 1992, to: 2004 });
    expect(t.episodes[0].events[0]).toMatchObject({ from: 1992, to: 2004 });
    expect(t.yearMax).toBeGreaterThanOrEqual(2004);
  });

  it('lets a relation year beyond the founding span extend the episode and the axis', () => {
    // Without this, a 2021 relation would fall beyond a 1990-founded axis.
    const late = node({ id: 'l', name: 'Late', founded_date: '1975-01-01', founded_precision: 'year' });
    const t = buildTimeline(
      {
        nodes: [A, late],
        edges: [edge({ parent_org_id: 'l', child_org_id: 'a', relation_date: '2021-06-21', end_precision: 'day' })],
      },
      null,
    );
    const [lateOrg] = t.episodes[0].orgs.filter((o) => o.id === 'l');
    expect(lateOrg).toMatchObject({ startYear: 1975, endYear: 2021 });
    expect(t.yearMax).toBeGreaterThanOrEqual(2021);
    expect(t.episodes[0].endYear).toBe(2021);
  });

  it('uses window-filtered anchors: a founding outside the window does not show', () => {
    // KUKA-style: founded 1898 but the only in-window event is a 2016 relation.
    const kuka = node({ id: 'k', name: 'KUKA', founded_date: '1898-01-01', founded_precision: 'year' });
    const midea = node({ id: 'm', name: 'Midea', founded_date: '1968-01-01', founded_precision: 'year' });
    const t = buildTimeline(
      {
        nodes: [kuka, midea],
        edges: [edge({ parent_org_id: 'm', child_org_id: 'k', relation_date: '2016-06-28', end_precision: 'day' })],
      },
      { from: 2016, to: 2024 },
    );
    expect(t.episodes[0].orgs.map((o) => [o.name, o.startYear, o.endYear])).toEqual([
      ['KUKA', 2016, 2016],
      ['Midea', 2016, 2016],
    ]);
    expect(t.episodes[0].startYear).toBe(2016);
    expect(t.episodes[0].endYear).toBe(2016);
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
      { nodes: [A, B, UNDATED], edges: [edge({ parent_org_id: 'a', child_org_id: 'b' })] },
      { from: 1900, to: 1901 },
    );
    expect(t.episodes).toEqual([]);
    expect(t.isolated).toEqual([]);
    expect(t.emptyWindow).toBe(true);
    // Undated orgs are still listed (the screen note says so; it must not hide them).
    expect(t.undated.map((o) => o.name)).toEqual(['Foxtrot']);
  });

  it('dates an org by its relation years when it has no founding date', () => {
    const relationOnly = node({ id: 'ro', name: 'RelationOnly' });
    const t = buildTimeline(
      {
        nodes: [relationOnly, A],
        edges: [edge({ parent_org_id: 'ro', child_org_id: 'a', relation_date: '2016-01-01' })],
      },
      null,
    );
    expect(t.undated).toEqual([]);
    expect(t.episodes[0].orgs.map((o) => [o.name, o.startYear])).toEqual([
      ['Alpha', 1986],
      ['RelationOnly', 2016],
    ]);
  });

  it('keeps the full anchor span of a relation that only partly overlaps the window', () => {
    // relation 1990–2005 with t=2000-2010: the event overlaps the window, so the
    // whole span stays on screen (full span, not clipped to the window).
    const x = node({ id: 'x', name: 'X', founded_date: '1980-01-01', founded_precision: 'year' });
    const t = buildTimeline(
      {
        nodes: [x],
        edges: [
          edge({
            parent_org_id: 'x',
            child_org_id: 'a',
            relation_date: '1990-01-01',
            end_date: '2005-01-01',
            end_precision: 'year',
          }),
        ],
      },
      { from: 2000, to: 2010 },
    );
    expect(t.isolated[0]).toMatchObject({ startYear: 1990, endYear: 2005 });
    expect(t.yearMin).toBe(1990);
  });

  it('sorts episodes by their earliest anchor year', () => {
    const t = buildTimeline(
      {
        nodes: [D, A, C, B],
        edges: [edge({ parent_org_id: 'c', child_org_id: 'd' }), edge({ parent_org_id: 'a', child_org_id: 'b' })],
      },
      null,
    );
    expect(t.episodes.map((e) => e.startYear)).toEqual([1986, 2001]);
  });

  it('keeps orgs with no dated event at all in the undated strip, never positioned', () => {
    const t = buildTimeline({ nodes: [A, UNDATED], edges: [edge({ parent_org_id: 'a', child_org_id: 'f' })] }, null);
    expect(t.episodes).toEqual([]);
    expect(t.isolated.map((o) => o.id)).toEqual(['a']);
    expect(t.undated.map((o) => o.id)).toEqual(['f']);
  });
});

describe('band labels (AC: year band + precision letter on screen)', () => {
  it('renders the org name with its precision letter', () => {
    const t = buildTimeline({ nodes: [A], edges: [] }, null);
    expect(orgBandLabel(t.isolated[0])).toBe('Alpha (Y)');
    expect(yearTag('month')).toBe('M');
    expect(yearTag('day')).toBe('D');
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
