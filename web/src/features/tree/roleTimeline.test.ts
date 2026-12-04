import { describe, expect, it } from 'vitest';
import type { OrgFactRow } from '../../lib/types';
import { latestRole, roleFreshness, roleTimeline } from './roleTimeline';

const ROLE = new Set(['worked_at']);

function fact(over: Partial<OrgFactRow> = {}): OrgFactRow {
  return {
    id: 'f1',
    predicate: 'worked_at',
    label_zh: '任职',
    label_en: 'worked at',
    status: 'published',
    conflict_key: 'k1',
    subject_kind: 'person',
    subject_id: 'p1',
    subject_name: 'Marc Raibert',
    object_kind: 'org',
    object_id: 'o-mit',
    object_name: 'MIT',
    start_date: null,
    start_precision: 'unknown',
    end_date: null,
    end_precision: null,
    qualifier: 'exact',
    amount: null,
    certainty: 'exact',
    attrs: { role: '教授' },
    no_source: false,
    sources: [],
    ...over,
  };
}

const MIT = fact({
  id: 'f-mit',
  conflict_key: 'k-mit',
  start_date: '1986-01-01',
  start_precision: 'year',
  end_date: '1992-01-01',
  end_precision: 'year',
});
const BD = fact({
  id: 'f-bd',
  conflict_key: 'k-bd',
  object_id: 'o-bd',
  object_name: 'Boston Dynamics',
  start_date: '1992-01-01',
  start_precision: 'year',
  end_date: '2022-01-01',
  end_precision: 'year',
});

describe('roleTimeline', () => {
  it('orders roles by start and draws no gap between contiguous stints', () => {
    const t = roleTimeline([BD, MIT], ROLE);
    expect(t.roles.map((r) => r.orgName)).toEqual(['MIT', 'Boston Dynamics']);
    expect(t.gaps).toEqual([]);
  });

  it('draws a half-open gap from the first uncovered day to the next start', () => {
    const early = { ...MIT, end_date: '1990-01-01', end_precision: 'year' as const };
    const t = roleTimeline([BD, early], ROLE);
    expect(t.gaps).toEqual([{ afterKey: 'k-mit', from: '1991-01-01', to: '1992-01-01' }]);
  });

  it('uses the running covered end, so a long earlier role hides a later hole', () => {
    // A 1980–2000 covers B 1985–1986 and C 1990–1991: no band, even though
    // B→C alone would leave one.
    const a = fact({
      id: 'f-a',
      conflict_key: 'k-a',
      start_date: '1980-01-01',
      start_precision: 'year',
      end_date: '2000-01-01',
      end_precision: 'year',
    });
    const b = fact({
      id: 'f-b',
      conflict_key: 'k-b',
      start_date: '1985-01-01',
      start_precision: 'year',
      end_date: '1986-01-01',
      end_precision: 'year',
    });
    const c = fact({
      id: 'f-c',
      conflict_key: 'k-c',
      start_date: '1990-01-01',
      start_precision: 'year',
      end_date: '1991-01-01',
      end_precision: 'year',
    });
    const t = roleTimeline([c, a, b], ROLE);
    expect(t.roles.map((r) => r.key)).toEqual(['k-a', 'k-b', 'k-c']);
    expect(t.gaps).toEqual([]);
  });

  it('draws no band while any role has no readable start', () => {
    // The undated role could sit inside the hole, so the band would be a guess.
    const early = { ...MIT, end_date: '1990-01-01', end_precision: 'year' as const };
    const undated = fact({ id: 'f-u', conflict_key: 'k-u', start_date: null, start_precision: 'unknown' });
    const t = roleTimeline([early, undated, BD], ROLE);
    expect(t.undated.map((r) => r.key)).toEqual(['k-u']);
    expect(t.gaps).toEqual([]);
  });

  it('draws one band for two roles sharing an end, after the last of them', () => {
    // a and b both end 1990; the band must render once, after b (the slot right
    // before c), not above the nested b.
    const a = fact({
      id: 'f-a',
      conflict_key: 'k-a',
      start_date: '1980-01-01',
      start_precision: 'year',
      end_date: '1990-01-01',
      end_precision: 'year',
    });
    const b = fact({
      id: 'f-b',
      conflict_key: 'k-b',
      start_date: '1985-01-01',
      start_precision: 'year',
      end_date: '1990-01-01',
      end_precision: 'year',
    });
    const c = fact({
      id: 'f-c',
      conflict_key: 'k-c',
      start_date: '2000-01-01',
      start_precision: 'year',
      end_date: '2001-01-01',
      end_precision: 'year',
    });
    const t = roleTimeline([a, b, c], ROLE);
    expect(t.gaps).toEqual([{ afterKey: 'k-b', from: '1991-01-01', to: '2000-01-01' }]);
  });

  it('anchors a band immediately before the next role, not to the slot that set the coverage', () => {
    // a covers b (1985–1986); the hole 2011–2014 follows b, so the band renders
    // after b, before c — not above the earlier stint.
    const a = fact({
      id: 'f-a',
      conflict_key: 'k-a',
      start_date: '1980-01-01',
      start_precision: 'year',
      end_date: '2010-01-01',
      end_precision: 'year',
    });
    const b = fact({
      id: 'f-b',
      conflict_key: 'k-b',
      start_date: '1985-01-01',
      start_precision: 'year',
      end_date: '1986-01-01',
      end_precision: 'year',
    });
    const c = fact({
      id: 'f-c',
      conflict_key: 'k-c',
      start_date: '2015-01-01',
      start_precision: 'year',
      end_date: '2016-01-01',
      end_precision: 'year',
    });
    const t = roleTimeline([b, a, c], ROLE);
    expect(t.gaps).toEqual([{ afterKey: 'k-b', from: '2011-01-01', to: '2015-01-01' }]);
  });

  it('draws no band when the next role starts the day after coverage ends', () => {
    // Year precision ending 1991 covers through 1991-12-31; the next role starts
    // 1992-01-01 — adjacent days, so the band would be zero-length and inverted.
    const early = { ...MIT, end_date: '1991-01-01', end_precision: 'year' as const };
    expect(roleTimeline([BD, early], ROLE).gaps).toEqual([]);
    const dayEarly = { ...MIT, end_date: '1992-01-01', end_precision: 'day' as const };
    const dayNext = { ...BD, start_date: '1992-01-02', start_precision: 'day' as const };
    expect(roleTimeline([dayNext, dayEarly], ROLE).gaps).toEqual([]);
  });

  it('only treats person → org facts as roles, never the reverse orientation', () => {
    const reversed = fact({
      id: 'f-rev',
      conflict_key: 'k-rev',
      subject_kind: 'org',
      subject_id: 'o-bd',
      subject_name: 'Boston Dynamics',
      object_kind: 'person',
      object_id: 'p1',
      object_name: 'Marc Raibert',
    });
    const t = roleTimeline([MIT, reversed], ROLE);
    expect(t.roles.map((r) => r.key)).toEqual(['k-mit']);
    expect(t.undated).toEqual([]);
    // it must not fall between the role list and the "other facts" list
    expect(t.others.map((f) => f.id)).toEqual(['f-rev']);
  });

  it('does not draw a gap when the stints overlap', () => {
    const long = { ...MIT, end_date: '1993-01-01' };
    const t = roleTimeline([long, BD], ROLE);
    expect(t.gaps).toEqual([]);
  });

  it('draws no gap after an open-ended role and renders it as 至今', () => {
    const open: OrgFactRow = { ...BD, end_date: null, end_precision: null, attrs: { role: '创始人' } };
    const t = roleTimeline([MIT, open], ROLE);
    expect(t.roles[1].openEnded).toBe(true);
    expect(t.roles[1].endText).toBe('至今');
    expect(t.gaps).toEqual([]);
  });

  it('lists a role with no readable start as undated instead of placing it', () => {
    const undated = fact({ id: 'f-unknown', conflict_key: 'k-unknown', start_date: null, start_precision: 'unknown' });
    const t = roleTimeline([MIT, undated], ROLE);
    expect(t.roles.map((r) => r.key)).toEqual(['k-mit']);
    expect(t.undated.map((r) => r.key)).toEqual(['k-unknown']);
    expect(t.gaps).toEqual([]);
  });

  it('marks an unreadable end precision undecidable and refuses to draw the band', () => {
    // end_date without a usable precision violates the date/precision pairing
    // rule, but a shaped row could still arrive that way; the band must not.
    const broken = { ...MIT, end_date: '1990-01-01', end_precision: 'unknown' };
    const t = roleTimeline([broken, BD], ROLE);
    expect(t.roles[0].undecidable).toBe(true);
    expect(t.gaps).toEqual([]);
  });

  it('groups a disputed stint by conflict_key and takes the union of its spans', () => {
    const disputed = {
      ...MIT,
      id: 'f-mit-2',
      status: 'disputed' as const,
      end_date: '1994-01-01',
      end_precision: 'year' as const,
    };
    const t = roleTimeline([MIT, disputed], ROLE);
    expect(t.roles).toHaveLength(1);
    expect(t.roles[0].disputed).toBe(true);
    expect(t.roles[0].end?.to).toBe('1994-12-31');
  });

  it('puts a non-role fact in others instead of dropping it', () => {
    const founded = fact({ predicate: 'founded', object_kind: null, object_id: null, object_name: null });
    const t = roleTimeline([founded, MIT], ROLE);
    expect(t.roles).toHaveLength(1);
    expect(t.others.map((f) => f.id)).toEqual(['f1']);
  });

  it('prints no precision letter on 至今 for a disputed open-ended group', () => {
    const closed = { ...BD, id: 'f-bd-open', status: 'disputed' as const };
    const open = { ...BD, id: 'f-bd-open2', end_date: null, end_precision: null, status: 'disputed' as const };
    const t = roleTimeline([open, closed], ROLE);
    expect(t.roles[0].openEnded).toBe(true);
    expect(t.roles[0].endText).toBe('至今');
    expect(t.roles[0].endPrecision).toBeNull();
  });

  it('ignores facts outside the registry role predicates', () => {
    const founded = fact({ predicate: 'founded', object_kind: null, object_id: null, object_name: null });
    const t = roleTimeline([founded, MIT], ROLE);
    expect(t.roles).toHaveLength(1);
  });
});

describe('roleFreshness (FR-019)', () => {
  const now = new Date('2026-12-04T00:00:00Z');

  it('takes the newest accessed_at among the role sources', () => {
    const role = roleTimeline(
      [
        {
          ...MIT,
          sources: [
            {
              title: 'a',
              url: null,
              kind: null,
              quote: null,
              locator: null,
              author: null,
              page: null,
              published_at: null,
              accessed_at: '2024-01-01T00:00:00Z',
            },
            {
              title: 'b',
              url: null,
              kind: null,
              quote: null,
              locator: null,
              author: null,
              page: null,
              published_at: null,
              accessed_at: '2026-11-19T00:00:00Z',
            },
          ],
        },
      ],
      ROLE,
    ).roles[0];
    expect(roleFreshness(role, now)).toEqual({ asOf: '2026-11-19', stale: false });
    expect(latestRole([role])?.key).toBe('k-mit');
  });

  it('treats exactly one year as fresh and one day more as stale', () => {
    const role = (accessed: string) =>
      roleTimeline(
        [
          {
            ...MIT,
            sources: [
              {
                title: 'a',
                url: null,
                kind: null,
                quote: null,
                locator: null,
                author: null,
                page: null,
                published_at: null,
                accessed_at: accessed,
              },
            ],
          },
        ],
        ROLE,
      ).roles[0];
    expect(roleFreshness(role('2025-12-04T00:00:00Z'), now).stale).toBe(false);
    expect(roleFreshness(role('2025-12-03T00:00:00Z'), now).stale).toBe(true);
  });

  it('stays fresh at exactly one year even when the page opens after midnight', () => {
    // PersonDrawer passes `new Date()`; a day-granular "最近确认" must not flip
    // to stale one second into the day.
    const role = roleTimeline(
      [
        {
          ...MIT,
          sources: [
            {
              title: 'a',
              url: null,
              kind: null,
              quote: null,
              locator: null,
              author: null,
              page: null,
              published_at: null,
              accessed_at: '2025-12-04T00:00:00Z',
            },
          ],
        },
      ],
      ROLE,
    ).roles[0];
    expect(roleFreshness(role, new Date('2026-12-04T00:00:01Z')).stale).toBe(false);
    expect(roleFreshness(role, new Date('2026-12-05T00:00:00Z')).stale).toBe(true);
  });

  it('reports unknown when no source carries an access date', () => {
    const role = roleTimeline([MIT], ROLE).roles[0];
    expect(roleFreshness(role, now)).toEqual({ asOf: null, stale: false });
  });
});
