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

export type FilterAxis = 'time' | 'region' | 'kind';

export interface FilterState {
  time: { from: number; to: number } | null;
  region: string | null;
  kind: string | null;
}

export interface FilterParse {
  state: FilterState;
  /** the raw value with only the accepted parts, in the author's order */
  normalized: string | null;
  notices: string[];
}

export const REGIONS = ['US', 'CN', 'DE', 'JP', 'EU'] as const;
export const KINDS = ['company', 'lab', 'program', 'team', 'government', 'other'] as const;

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
  const empty: FilterState = { time: null, region: null, kind: null };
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
      const range = value.split('-');
      const from = Number.parseInt(range[0], 10);
      const to = range[1] ? Number.parseInt(range[1], 10) : from;
      if (!YEAR_RE.test(range[0]) || (range[1] !== undefined && !YEAR_RE.test(range[1]))) {
        notices.push(`时间筛选 ${value} 不是年份或年份区间，已忽略。`);
        continue;
      }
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

export function applyFilters(nodes: TreeNodeRow[], state: FilterState): TreeNodeRow[] {
  return nodes.filter((node) => {
    if (state.region !== null && (node.country_code ?? '').toUpperCase() !== state.region) return false;
    if (state.kind !== null && node.kind !== state.kind) return false;
    if (state.time !== null && !inWindow(foundingYear(node), state.time)) return false;
    return true;
  });
}

export interface MissingCounts {
  /** always reported, including 0 — never conflated with "no missing values" */
  time: number;
  region: number;
  kind: number;
}

/** Missing-value counts over the full dataset, before filtering (FR-005). */
export function missingCounts(nodes: TreeNodeRow[]): MissingCounts {
  return {
    time: nodes.filter((node) => foundingYear(node) === null).length,
    region: nodes.filter((node) => !node.country_code).length,
    kind: nodes.filter((node) => !node.kind).length,
  };
}

/** `1980-2000` for the UI; `null` when both bounds are empty. */
export function timeFilterValue(from: string, to: string): string | null {
  const a = from.trim();
  const b = to.trim();
  if (!YEAR_RE.test(a) && !YEAR_RE.test(b)) return null;
  if (YEAR_RE.test(a) && YEAR_RE.test(b)) {
    const lo = Math.min(Number(a), Number(b));
    const hi = Math.max(Number(a), Number(b));
    return lo === hi ? String(lo) : `${lo}-${hi}`;
  }
  return YEAR_RE.test(a) ? a : b;
}
