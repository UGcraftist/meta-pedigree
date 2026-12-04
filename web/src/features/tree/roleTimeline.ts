/**
 * Pure role-timeline rules for the S-07 person screen (T-024, FR-017/FR-019).
 * Kept out of the component so vitest pins the two things a reader must be able
 * to trust: one slot per conflict group (never one row per array position), and
 * a gap band only where the recorded intervals genuinely leave a hole.
 *
 * Interval rules (NFR-014 half-open, FR-003 precision):
 *   - a slot's span is the union (widest reading) of its rows — no winner is
 *     picked (FR-004);
 *   - a gap exists iff prev.end.to < next.start.from;
 *   - no gap after an open-ended role, after overlapping roles, or when a
 *     precision makes the boundary undecidable (the slot says so instead of
 *     drawing a confident band);
 *   - roles with no readable start are listed as undated, never placed at an
 *     invented position.
 */
import type { OrgFactRow } from '../../lib/types';
import { formatDate, precisionSpan, type DateSpan } from './format';
import { groupFacts } from './facts';

export interface RoleSlot {
  key: string;
  /** attrs.role (FR-009 registry-typed), null when the fact has none. */
  role: string | null;
  orgId: string | null;
  orgName: string | null;
  start: DateSpan | null;
  /** null when the role is open-ended (`end_date` absent). */
  end: DateSpan | null;
  startText: string | null;
  endText: string | null;
  openEnded: boolean;
  /** a date exists but its precision cannot be read: never draw a confident band */
  undecidable: boolean;
  disputed: boolean;
  facts: OrgFactRow[];
}

export interface RoleGap {
  /** inclusive end of the previous role */
  from: string;
  /** start of the next role; the band is [from, to) per NFR-014 */
  to: string;
}

export interface PersonTimeline {
  roles: RoleSlot[];
  undated: RoleSlot[];
  gaps: RoleGap[];
}

function minDate(a: string, b: string): string {
  return a <= b ? a : b;
}

function maxDate(a: string, b: string): string {
  return a >= b ? a : b;
}

function toSlot(key: string, facts: OrgFactRow[]): RoleSlot {
  const first = facts[0];
  const spans = facts.map((fact) => ({
    fact,
    start: fact.start_date ? precisionSpan(fact.start_date, fact.start_precision) : null,
    end: fact.end_date ? precisionSpan(fact.end_date, fact.end_precision) : null,
  }));

  // A date whose precision cannot be read, or a group whose rows disagree on
  // whether a boundary exists at all, leaves the boundary undecidable.
  const someStartMissing = spans.some((s) => s.fact.start_date === null);
  const undecidable =
    spans.some((s) => (s.fact.start_date !== null && s.start === null) || (s.fact.end_date !== null && s.end === null)) ||
    (facts.length > 1 && someStartMissing);

  const startSpans = spans.filter((s) => s.start !== null);
  const endSpans = spans.filter((s) => s.end !== null);
  const openEnded = spans.some((s) => s.fact.end_date === null);

  const start = startSpans.length
    ? {
        from: startSpans.map((s) => s.start!.from).reduce(minDate),
        to: startSpans.map((s) => s.start!.to).reduce(maxDate),
      }
    : null;
  const end = openEnded || endSpans.length === 0
    ? null
    : {
        from: endSpans.map((s) => s.end!.from).reduce(minDate),
        to: endSpans.map((s) => s.end!.to).reduce(maxDate),
      };

  const earliestStart = startSpans.reduce<OrgFactRow | null>(
    (best, s) => (best === null || s.fact.start_date! < best.start_date! ? s.fact : best),
    null,
  );
  const latestEnd = endSpans.reduce<OrgFactRow | null>(
    (best, s) => (best === null || s.fact.end_date! > best.end_date! ? s.fact : best),
    null,
  );

  const role = facts
    .map((fact) => (fact.attrs?.role !== undefined && typeof fact.attrs.role === 'string' ? fact.attrs.role : null))
    .find((value) => value !== null) ?? null;

  return {
    key,
    role,
    orgId: first.object_id,
    orgName: first.object_name,
    start,
    end,
    startText: earliestStart
      ? formatDate(earliestStart.start_date, earliestStart.start_precision)
      : null,
    endText: openEnded ? '至今' : latestEnd ? formatDate(latestEnd.end_date, latestEnd.end_precision) : null,
    openEnded,
    undecidable,
    disputed: facts.length > 1,
    facts,
  };
}

function byStart(a: RoleSlot, b: RoleSlot): number {
  if (a.start!.from !== b.start!.from) return a.start!.from < b.start!.from ? -1 : 1;
  const ae = a.end?.to ?? '\uffff';
  const be = b.end?.to ?? '\uffff';
  if (ae !== be) return ae < be ? -1 : 1;
  return a.key < b.key ? -1 : a.key > b.key ? 1 : 0;
}

/** Build the roles (grouped by conflict_key), their order and the gaps between them. */
export function roleTimeline(facts: OrgFactRow[], rolePredicates: ReadonlySet<string>): PersonTimeline {
  const roleFacts = facts.filter((fact) => rolePredicates.has(fact.predicate));
  const slots = groupFacts(roleFacts).map((group) => toSlot(group.key, group.facts));
  const roles = slots.filter((slot) => slot.start !== null).sort(byStart);
  const undated = slots.filter((slot) => slot.start === null).sort((a, b) => (a.key < b.key ? -1 : 1));

  const gaps: RoleGap[] = [];
  for (let i = 1; i < roles.length; i += 1) {
    const prev = roles[i - 1];
    const next = roles[i];
    if (prev.undecidable || next.undecidable) continue;
    if (prev.end === null) continue;
    if (prev.end.to < next.start!.from) {
      gaps.push({ from: prev.end.to, to: next.start!.from });
    }
  }
  return { roles, undated, gaps };
}

/**
 * FR-019: the latest role is the one with the greatest start (open-ended or
 * longest- ending wins a tie, then the conflict key for determinism). The as-of
 * date is the newest `accessed_at` among that role's sources — never a
 * back-dated value and never the fact's own date.
 */
export function latestRole(roles: RoleSlot[]): RoleSlot | null {
  return roles.reduce<RoleSlot | null>((best, slot) => {
    if (best === null) return slot;
    if (slot.start!.from !== best.start!.from) return slot.start!.from > best.start!.from ? slot : best;
    const se = slot.end?.to ?? '\uffff';
    const be = best.end?.to ?? '\uffff';
    if (se !== be) return se > be ? slot : best;
    return slot.key < best.key ? slot : best;
  }, null);
}

export interface Freshness {
  /** YYYY-MM-DD of the newest access date, null when no source carries one. */
  asOf: string | null;
  stale: boolean;
}

/** > 1 year (365 days) since the newest access date. The boundary is not stale. */
export function roleFreshness(role: RoleSlot | null, now: Date, yearMs = 365 * 24 * 60 * 60 * 1000): Freshness {
  const days = (role?.facts ?? [])
    .flatMap((fact) => fact.sources ?? [])
    .map((source) => source.accessed_at?.slice(0, 10))
    .filter((value): value is string => Boolean(value));
  if (days.length === 0) return { asOf: null, stale: false };
  const asOf = days.reduce(maxDate);
  const asOfMs = Date.parse(`${asOf}T00:00:00Z`);
  return { asOf, stale: now.getTime() - asOfMs > yearMs };
}
