/**
 * S-03 timeline model (T-011, CR-013). Pure: no React, no fetch.
 *
 * Input is the same payload the tree already has (`tree_nodes` + `tree_edges`),
 * because CR-013 retired the `timeline_events` view. Rules:
 *   - episode = connected component of the undirected org graph;
 *   - a component of one org is "无谱系" (rendered, still focusable, FR-025);
 *   - a year-precision date is a band, never a point (FR-003);
 *   - **anchor years** = the org's first and last dated event (founding year or
 *     a relation date) inside the time window; they drive the band, the episode
 *     header and the axis, so a relation year outside the founding span extends
 *     the axis instead of falling beyond it (CR-013 §2);
 *   - a time window (`t=YYYY` / `t=YYYY-YYYY`) keeps an org when its founding
 *     year or one of its relation dates falls inside it;
 *   - an org with neither a founding date nor a dated relation is listed as
 *     "时间未知" instead of being placed at an invented position.
 */
import type { TreeData } from '../../lib/api';
import { precisionSpan } from '../tree/format';

export interface TimeWindow {
  from: number;
  to: number;
}

export interface TimelineOrg {
  id: string;
  name: string;
  precision: string;
  /** anchor years: first/last dated event inside the window, inclusive */
  startYear: number | null;
  endYear: number | null;
  /** more than one year between the anchor years (a band, not a point) */
  ranged: boolean;
}

export interface TimelineEvent {
  id: string;
  predicate: string;
  from: number;
  to: number;
  childName: string;
  parentName: string;
}

export interface TimelineEpisode {
  key: string;
  orgs: TimelineOrg[];
  events: TimelineEvent[];
  /** earliest anchor start / latest anchor end across the episode */
  startYear: number | null;
  endYear: number | null;
}

export interface TimelineModel {
  episodes: TimelineEpisode[];
  /** dated orgs with no relation edge among the displayed orgs */
  isolated: TimelineOrg[];
  /** orgs with neither a founding date nor a dated relation ever recorded */
  undated: TimelineOrg[];
  yearMin: number;
  yearMax: number;
  /** a window was set and no dated org falls inside it */
  emptyWindow: boolean;
}

const PRECISION_TAG: Record<string, string> = { day: 'D', month: 'M', year: 'Y', unknown: '?' };

/** The precision letter shown next to a date (`1986(Y)`); also used by the screen. */
export function yearTag(precision: string): string {
  return PRECISION_TAG[precision] ?? precision;
}

/** `t=YYYY` or `t=YYYY-YYYY`; the URL parser already rejected anything else. */
export function parseTimeWindow(raw: string | null): TimeWindow | null {
  if (!raw) return null;
  const match = /^(\d{4})(?:-(\d{4}))?$/.exec(raw);
  if (!match) return null;
  const a = Number.parseInt(match[1], 10);
  const b = match[2] ? Number.parseInt(match[2], 10) : a;
  return { from: Math.min(a, b), to: Math.max(a, b) };
}

function yearOf(date: string | null): number | null {
  if (!date) return null;
  const year = Number.parseInt(date.slice(0, 4), 10);
  return Number.isFinite(year) ? year : null;
}

/** The founding span's years; a year-only date spans that whole year. */
function foundingYears(org: TreeData['nodes'][number]): { start: number; end: number } | null {
  const span = precisionSpan(org.founded_date, org.founded_precision);
  if (!span) return null;
  const start = yearOf(span.from);
  const end = yearOf(span.to);
  if (start === null || end === null) return null;
  return { start, end };
}

function edgeYears(edge: TreeData['edges'][number]): { from: number; to: number } | null {
  const from = yearOf(edge.relation_date);
  if (from === null) return null;
  const span = edge.end_date ? precisionSpan(edge.end_date, edge.end_precision) : null;
  const to = span ? (yearOf(span.to) ?? from) : from;
  return { from, to: Math.max(from, to) };
}

function inWindow(from: number, to: number, window: TimeWindow | null): boolean {
  return window === null || (to >= window.from && from <= window.to);
}

/** The band geometry the screen renders, exposed so vitest can pin it (AC). */
export function orgBandYears(org: TimelineOrg): { from: number; to: number } | null {
  if (org.startYear === null || org.endYear === null) return null;
  return { from: org.startYear, to: org.endYear };
}

/** The visible label of an org band, e.g. `MIT (Y)` (AC: precision on screen). */
export function orgBandLabel(org: TimelineOrg): string {
  return `${org.name} (${yearTag(org.precision)})`;
}

/**
 * Anchor years of one org: min/max over its founding span and its relation
 * dates, each kept only when it overlaps the window. `null` means the org has
 * no dated event inside the window.
 */
function anchorYears(
  founding: { start: number; end: number } | null,
  edges: TreeData['edges'],
  window: TimeWindow | null,
): { start: number; end: number } | null {
  const years: number[] = [];
  if (founding && inWindow(founding.start, founding.end, window)) years.push(founding.start, founding.end);
  for (const edge of edges) {
    const span = edgeYears(edge);
    if (span && inWindow(span.from, span.to, window)) years.push(span.from, span.to);
  }
  if (years.length === 0) return null;
  return { start: Math.min(...years), end: Math.max(...years) };
}

function toOrg(
  org: TreeData['nodes'][number],
  founding: { start: number; end: number } | null,
  anchor: { start: number; end: number } | null,
): TimelineOrg {
  return {
    id: org.id,
    name: org.name,
    precision: org.founded_precision,
    startYear: anchor?.start ?? null,
    endYear: anchor?.end ?? null,
    ranged: anchor !== null && anchor.end > anchor.start,
  };
}

/** Build the S-03 model from the tree payload plus the optional time window. */
export function buildTimeline(data: TreeData, window: TimeWindow | null): TimelineModel {
  const nameById = new Map(data.nodes.map((n) => [n.id, n.name]));
  const edgesByOrg = new Map<string, TreeData['edges']>();
  for (const edge of data.edges) {
    for (const id of [edge.child_org_id, edge.parent_org_id]) {
      const list = edgesByOrg.get(id);
      if (list) list.push(edge);
      else edgesByOrg.set(id, [edge]);
    }
  }

  const dated: TimelineOrg[] = [];
  const undated: TimelineOrg[] = [];
  for (const node of data.nodes) {
    const founding = foundingYears(node);
    const edges = edgesByOrg.get(node.id) ?? [];
    const anyDatedRelation = edges.some((edge) => edgeYears(edge) !== null);
    if (founding === null && !anyDatedRelation) {
      // No dated event ever recorded: list it, never invent a position.
      undated.push(toOrg(node, null, null));
      continue;
    }
    const anchor = anchorYears(founding, edges, window);
    if (anchor === null) continue; // all of its events fall outside the window
    dated.push(toOrg(node, founding, anchor));
  }
  dated.sort((a, b) => (a.startYear ?? 0) - (b.startYear ?? 0) || a.name.localeCompare(b.name));
  undated.sort((a, b) => a.name.localeCompare(b.name));

  const keep = new Set(dated.map((org) => org.id));
  const adjacency = new Map<string, Set<string>>();
  for (const id of keep) adjacency.set(id, new Set());
  for (const edge of data.edges) {
    if (!keep.has(edge.child_org_id) || !keep.has(edge.parent_org_id)) continue;
    adjacency.get(edge.child_org_id)!.add(edge.parent_org_id);
    adjacency.get(edge.parent_org_id)!.add(edge.child_org_id);
  }

  // Connected components (undirected). A component of one dated org is a
  // non-lineage org: rendered in its own strip, not hidden.
  const orgById = new Map(dated.map((org) => [org.id, org]));
  const seen = new Set<string>();
  const episodes: TimelineEpisode[] = [];
  const isolated: TimelineOrg[] = [];
  for (const org of dated) {
    if (seen.has(org.id)) continue;
    const stack = [org.id];
    const ids: string[] = [];
    seen.add(org.id);
    while (stack.length > 0) {
      const id = stack.pop()!;
      ids.push(id);
      for (const next of adjacency.get(id) ?? []) {
        if (!seen.has(next)) {
          seen.add(next);
          stack.push(next);
        }
      }
    }
    const members = ids
      .map((id) => orgById.get(id)!)
      .sort((a, b) => (a.startYear ?? 0) - (b.startYear ?? 0) || a.name.localeCompare(b.name));
    if (members.length === 1) {
      isolated.push(members[0]);
      continue;
    }
    const idSet = new Set(ids);
    const events: TimelineEvent[] = data.edges
      .filter((edge) => idSet.has(edge.child_org_id) && idSet.has(edge.parent_org_id))
      .flatMap((edge) => {
        const years = edgeYears(edge);
        if (!years || !inWindow(years.from, years.to, window)) return [];
        return [
          {
            id: edge.fact_id,
            predicate: edge.predicate_code,
            from: years.from,
            to: years.to,
            childName: nameById.get(edge.child_org_id) ?? edge.child_org_id,
            parentName: nameById.get(edge.parent_org_id) ?? edge.parent_org_id,
          },
        ];
      });
    episodes.push({
      key: members.map((m) => m.id).join('|'),
      orgs: members,
      events,
      startYear: members.reduce<number | null>(
        (min, m) => (min === null ? m.startYear : Math.min(min, m.startYear!)),
        null,
      ),
      endYear: members.reduce<number | null>((max, m) => (max === null ? m.endYear : Math.max(max, m.endYear!)), null),
    });
  }
  isolated.sort((a, b) => (a.startYear ?? 0) - (b.startYear ?? 0) || a.name.localeCompare(b.name));
  episodes.sort(
    (a, b) =>
      (a.startYear ?? Number.MAX_SAFE_INTEGER) - (b.startYear ?? Number.MAX_SAFE_INTEGER) || a.key.localeCompare(b.key),
  );

  const years = [...dated, ...undated]
    .flatMap((org) => [org.startYear, org.endYear])
    .filter((y): y is number => y !== null);
  const thisYear = new Date().getUTCFullYear();
  const yearMin = years.length > 0 ? Math.min(...years) : thisYear - 10;
  const yearMaxRaw = years.length > 0 ? Math.max(...years) : thisYear;
  const yearMax = Math.max(yearMin + 1, yearMaxRaw);
  const emptyWindow = window !== null && episodes.length === 0 && isolated.length === 0;

  return { episodes, isolated, undated, yearMin, yearMax, emptyWindow };
}
