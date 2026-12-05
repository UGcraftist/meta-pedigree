/**
 * S-06 filters (T-013a, CR-015). Pure: `f=axis:value,...` validation, the
 * org filter itself, and the missing-value counts.
 *
 * PR A owns the axes that come from `tree_nodes` (time, region, kind). The
 * fact-derived axes (confidence = facts.certainty, source = facts.no_source)
 * land with T-013b, and `relation type` is deliberately not an org filter
 * (CR-015: it would orphan children and change the graph).
 */
import type { TreeNodeRow } from '../../lib/types';

export type FilterAxis = 'time' | 'region' | 'kind' | 'confidence' | 'source';

export interface FilterState {
  time: { from: number; to: number } | null;
  region: string | null;
  kind: string | null;
  /** facts.certainty, the actual enum (0001_init.sql:20) */
  confidence: string | null;
  /** facts.no_source: 'none' (has a fact without a source) | 'some' (has a sourced fact) */
  source: 'none' | 'some' | null;
}

export interface OrgFacet {
  /** published org-subject facts: their certainties and provenance state */
  certainties: Set<string>;
  anyNoSource: boolean;
  anySourced: boolean;
}

export interface FilterParse {
  state: FilterState;
  /** the raw value with only the accepted parts, in the author's order */
  normalized: string | null;
  notices: string[];
}

export const KINDS = ['company', 'lab', 'program', 'team', 'government', 'other', 'party'] as const;
// The schema's enum (0001_init.sql:20), not a guessed vocabulary.
export const CONFIDENCES = ['exact', 'circa', 'before', 'after', 'between', 'unknown'] as const;
export const SOURCES = ['none', 'some'] as const;

const YEAR_RE = /^\d{4}$/;

// Regions are ISO-3166-like codes from the data (the seed has ES/FR/KR/NO too),
// so validate the shape rather than a fixed list; an absent code simply yields
// zero results.
function isRegion(value: string): boolean {
  return /^[A-Za-z]{2,3}$/.test(value);
}

function isKind(value: string): boolean {
  return (KINDS as readonly string[]).includes(value);
}

/**
 * Parse `f=axis:value,...` in author order. Unknown axes/values are dropped
 * with a notice; the accepted text is returned as-is (never sorted) so a link
 * a reader already shared is not silently rewritten (T-009 contract).
 */
export function parseFilters(raw: string | null): FilterParse {
  const empty: FilterState = { time: null, region: null, kind: null, confidence: null, source: null };
  if (raw === null || raw === '') return { state: empty, normalized: null, notices: [] };
  const state: FilterState = { ...empty };
  const kept: string[] = [];
  const notices: string[] = [];
  const seen = new Map<FilterAxis, number>();
  for (const token of raw.split(',')) {
    const text = token.trim();
    if (text === '') continue;
    const colon = text.indexOf(':');
    if (colon <= 0) {
      notices.push(`筛选条件 ${text} 不完整，已忽略。`);
      continue;
    }
    const axis = text.slice(0, colon) as FilterAxis;
    const value = text.slice(colon + 1);
    if (axis === 'time') {
      if (!/^\d{4}(-\d{4})?$/.test(value)) {
        notices.push(`时间筛选 ${value} 不是年份或年份区间，已忽略。`);
        continue;
      }
      const range = value.split('-');
      const from = Number.parseInt(range[0], 10);
      const to = range[1] ? Number.parseInt(range[1], 10) : from;
      if (seen.has('time')) {
        notices.push('时间筛选出现多次，已采用最后一个。');
        kept[seen.get('time')!] = `time:${value}`;
      } else {
        seen.set('time', kept.length);
        kept.push(`time:${value}`);
      }
      state.time = { from: Math.min(from, to), to: Math.max(from, to) };
    } else if (axis === 'region') {
      if (!isRegion(value)) {
        notices.push(`地区筛选 ${value} 不是国家/地区代码，已忽略。`);
        continue;
      }
      if (seen.has('region')) {
        notices.push('地区筛选出现多次，已采用最后一个。');
        kept[seen.get('region')!] = `region:${value}`;
      } else {
        seen.set('region', kept.length);
        kept.push(`region:${value}`);
      }
      state.region = value.toUpperCase();
    } else if (axis === 'kind') {
      if (!isKind(value)) {
        notices.push(`类型筛选 ${value} 不在支持列表（${KINDS.join('/')}），已忽略。`);
        continue;
      }
      if (seen.has('kind')) {
        notices.push('类型筛选出现多次，已采用最后一个。');
        kept[seen.get('kind')!] = `kind:${value}`;
      } else {
        seen.set('kind', kept.length);
        kept.push(`kind:${value}`);
      }
      state.kind = value;
    } else if (axis === 'confidence') {
      if (!(CONFIDENCES as readonly string[]).includes(value)) {
        notices.push(`置信筛选 ${value} 不在支持列表（${CONFIDENCES.join('/')}），已忽略。`);
        continue;
      }
      if (seen.has('confidence')) {
        notices.push('置信筛选出现多次，已采用最后一个。');
        kept[seen.get('confidence')!] = `confidence:${value}`;
      } else {
        seen.set('confidence', kept.length);
        kept.push(`confidence:${value}`);
      }
      state.confidence = value;
    } else if (axis === 'source') {
      if (!(SOURCES as readonly string[]).includes(value)) {
        notices.push(`来源筛选 ${value} 不在支持列表（${SOURCES.join('/')}），已忽略。`);
        continue;
      }
      if (seen.has('source')) {
        notices.push('来源筛选出现多次，已采用最后一个。');
        kept[seen.get('source')!] = `source:${value}`;
      } else {
        seen.set('source', kept.length);
        kept.push(`source:${value}`);
      }
      state.source = value as 'none' | 'some';
    } else {
      notices.push(`未知筛选轴 ${String(axis)}，已忽略。`);
    }
  }
  return { state, normalized: kept.length > 0 ? kept.join(',') : null, notices };
}

function inWindow(year: number | null, window: { from: number; to: number }): boolean {
  return year !== null && year >= window.from && year <= window.to;
}

function foundingYear(node: TreeNodeRow): number | null {
  if (!node.founded_date) return null;
  const year = Number.parseInt(node.founded_date.slice(0, 4), 10);
  return Number.isFinite(year) ? year : null;
}

export function applyFilters(nodes: TreeNodeRow[], state: FilterState, facets?: Map<string, OrgFacet>): TreeNodeRow[] {
  return nodes.filter((node) => {
    if (state.region !== null && (node.country_code ?? '').toUpperCase() !== state.region) return false;
    if (state.kind !== null && node.kind !== state.kind) return false;
    if (state.time !== null && !inWindow(foundingYear(node), state.time)) return false;
    if (state.confidence !== null || state.source !== null) {
      // `undefined` means the fact data is still loading (or failed): the axis
      // is not applied yet rather than silently excluding every org.
      if (facets === undefined) return true;
      const facet = facets.get(node.id);
      // No published org fact means the fact-derived axes cannot be satisfied;
      // it is reported as missing, not silently included.
      if (!facet) return false;
      if (state.confidence !== null && !facet.certainties.has(state.confidence)) return false;
      if (state.source === 'none' && !facet.anyNoSource) return false;
      if (state.source === 'some' && !facet.anySourced) return false;
    }
    return true;
  });
}

export interface FactFacetRow {
  subject_id: string;
  certainty: string | null;
  no_source: boolean;
}

/** Build the confidence/source facet map from the paged facts rows (pure). */
export function buildFacets(rows: FactFacetRow[]): Map<string, OrgFacet> {
  const map = new Map<string, OrgFacet>();
  for (const row of rows) {
    const facet = map.get(row.subject_id) ?? { certainties: new Set<string>(), anyNoSource: false, anySourced: false };
    if (row.certainty) facet.certainties.add(row.certainty);
    if (row.no_source) facet.anyNoSource = true;
    else facet.anySourced = true;
    map.set(row.subject_id, facet);
  }
  return map;
}

/** Split search hits into the org/person groups the list renders. */
export function groupHits<T extends { entity_kind: string }>(hits: T[]): { orgs: T[]; persons: T[] } {
  return {
    orgs: hits.filter((hit) => hit.entity_kind === 'org'),
    persons: hits.filter((hit) => hit.entity_kind === 'person'),
  };
}

export interface MissingCounts {
  /** always reported, including 0 — never conflated with "no missing values" */
  time: number;
  region: number;
  kind: number;
  confidence: number;
  source: number;
}

/** Missing-value counts over the full dataset, before filtering (FR-005). */
export function missingCounts(nodes: TreeNodeRow[], facets?: Map<string, OrgFacet>): MissingCounts {
  return {
    time: nodes.filter((node) => foundingYear(node) === null).length,
    region: nodes.filter((node) => !node.country_code).length,
    kind: nodes.filter((node) => !node.kind).length,
    // Fact-derived axes: an org with no published org fact is "missing".
    confidence: facets ? nodes.filter((node) => !facets.has(node.id)).length : 0,
    source: facets ? nodes.filter((node) => !facets.has(node.id)).length : 0,
  };
}

/**
 * Rebuild `f` from the existing raw token order, replacing values in place and
 * appending new axes — a no-op Apply must not reorder a valid link.
 */
export function composeFilters(
  raw: string | null,
  values: {
    time: string | null;
    region: string | null;
    kind: string | null;
    confidence: string | null;
    source: string | null;
  },
): string | null {
  const tokens = raw
    ? raw
        .split(',')
        .map((token) => token.trim())
        .filter(Boolean)
    : [];
  const order: string[] = [];
  const seen = new Set<string>();
  for (const token of tokens) {
    const axis = token.slice(0, token.indexOf(':'));
    if (!['time', 'region', 'kind', 'confidence', 'source'].includes(axis)) continue;
    if (seen.has(axis)) continue;
    seen.add(axis);
    order.push(axis);
  }
  for (const axis of ['time', 'region', 'kind', 'confidence', 'source']) if (!seen.has(axis)) order.push(axis);
  const parts: string[] = [];
  for (const axis of order) {
    const value = values[axis as keyof typeof values];
    if (value) parts.push(`${axis}:${value}`);
  }
  return parts.length > 0 ? parts.join(',') : null;
}

/** The filtered `tree_nodes` payload plus the edges whose both ends survive. */
export function applyToTree<T extends { child_org_id: string; parent_org_id: string }>(
  nodes: TreeNodeRow[],
  edges: T[],
  state: FilterState,
  facets?: Map<string, OrgFacet>,
): { nodes: TreeNodeRow[]; edges: T[] } {
  const kept = applyFilters(nodes, state, facets);
  const ids = new Set(kept.map((node) => node.id));
  return { nodes: kept, edges: edges.filter((edge) => ids.has(edge.child_org_id) && ids.has(edge.parent_org_id)) };
}

/** `1980-2000` for the UI; `null` when both bounds are empty. */
export function timeFilterValue(from: string, to: string): string | null {
  const a = from.trim();
  const b = to.trim();
  if (a === '' && b === '') return null;
  // A single bad bound invalidates the pair; the panel shows an inline error
  // instead of silently applying half of what the reader typed.
  if ((a !== '' && !YEAR_RE.test(a)) || (b !== '' && !YEAR_RE.test(b))) return null;
  if (YEAR_RE.test(a) && YEAR_RE.test(b)) {
    const lo = Math.min(Number(a), Number(b));
    const hi = Math.max(Number(a), Number(b));
    return lo === hi ? String(lo) : `${lo}-${hi}`;
  }
  return YEAR_RE.test(a) ? a : b;
}
