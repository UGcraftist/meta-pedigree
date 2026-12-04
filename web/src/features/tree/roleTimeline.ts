/**
 * Pure role-timeline rules for the S-07 person screen (T-024, FR-017/FR-019).
 * Kept out of the component so vitest pins the two things a reader must be able
 * to trust: one slot per conflict group (never one row per array position), and
 * a gap band only where the recorded intervals genuinely leave a hole.
 *
 * Interval rules (NFR-014 half-open, FR-003 precision):
 *   - only person → org facts are roles (registry predicate + orientation);
 *   - a slot's span is the union (widest reading) of its rows — no winner is
 *     picked (FR-004);
 *   - a gap exists iff the day after the last covered day still precedes the
 *     next role's start; coverage is the running max end, so an earlier long
 *     role hides a hole between two later ones;
 *   - no band once a role is open-ended or its end precision is unreadable, and
 *     none while any role has no readable start (its position is unknown);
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
  /** precision of the displayed start/end, so the screen can show it (AC: 精度) */
  startPrecision: string | null;
  endPrecision: string | null;
  openEnded: boolean;
  /** a date exists but its precision cannot be read: never draw a confident band */
  undecidable: boolean;
  disputed: boolean;
  facts: OrgFactRow[];
}

export interface RoleGap {
  /** key of the slot immediately before the band in start order */
  afterKey: string;
  /** first day with no recorded coverage (inclusive); the band is [from, to) */
  from: string;
  /** start of the next role (exclusive: that day belongs to the next role) */
  to: string;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** `YYYY-MM-DD` shifted by whole days, UTC — the timeline is day-granular. */
export function shiftDay(date: string, days: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
}

export interface PersonTimeline {
  roles: RoleSlot[];
  undated: RoleSlot[];
  gaps: RoleGap[];
  /** facts that are not roles (other predicates, or a role predicate oriented org→person) */
  others: OrgFactRow[];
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
    spans.some(
      (s) => (s.fact.start_date !== null && s.start === null) || (s.fact.end_date !== null && s.end === null),
    ) ||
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
  const end =
    openEnded || endSpans.length === 0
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

  const role =
    facts
      .map((fact) => (fact.attrs?.role !== undefined && typeof fact.attrs.role === 'string' ? fact.attrs.role : null))
      .find((value) => value !== null) ?? null;

  return {
    key,
    role,
    orgId: first.object_id,
    orgName: first.object_name,
    start,
    end,
    startText: earliestStart ? formatDate(earliestStart.start_date, earliestStart.start_precision) : null,
    endText: openEnded ? '至今' : latestEnd ? formatDate(latestEnd.end_date, latestEnd.end_precision) : null,
    startPrecision: earliestStart?.start_precision ?? null,
    endPrecision: openEnded ? null : (latestEnd?.end_precision ?? null),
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
  // A role is oriented person → org (FR-009): the subject is the person and the
  // object the organisation. Registry predicates may also allow the reverse
  // orientation, so filter by kind — never by predicate alone.
  const roleFacts = facts.filter(
    (fact) => rolePredicates.has(fact.predicate) && fact.subject_kind === 'person' && fact.object_kind === 'org',
  );
  const slots = groupFacts(roleFacts).map((group) => toSlot(group.key, group.facts));
  const roles = slots.filter((slot) => slot.start !== null).sort(byStart);
  const undated = slots.filter((slot) => slot.start === null).sort((a, b) => (a.key < b.key ? -1 : 1));
  // Everything else stays visible on the person screen (FR-009): a role
  // predicate pointing the other way must not vanish between the two lists.
  const used = new Set(roleFacts.map((fact) => fact.id));
  const others = facts.filter((fact) => !used.has(fact.id));

  const gaps: RoleGap[] = [];
  // An undated role could sit anywhere, so its existence makes any hole
  // undecidable — the screen says so instead of drawing a confident band.
  if (undated.length === 0) {
    let covered: string | null = null; // last day covered by any role so far
    let openOrUnknown = false;
    let prev: RoleSlot | null = null; // last role in start order: the band follows it
    for (const slot of roles) {
      const firstUncovered = covered === null ? null : shiftDay(covered, 1);
      // Strict: the day after coverage equals the next start on adjacent days,
      // so a zero-length / inverted band is never produced.
      if (!openOrUnknown && firstUncovered !== null && prev !== null && firstUncovered < slot.start!.from) {
        gaps.push({ afterKey: prev.key, from: firstUncovered, to: slot.start!.from });
      }
      if (slot.openEnded || slot.undecidable || slot.end === null) {
        // covers every later day, or its end cannot be read: no honest band after it
        openOrUnknown = true;
      } else if (covered === null || slot.end.to > covered) {
        covered = slot.end.to;
      }
      prev = slot;
    }
  }
  return { roles, undated, gaps, others };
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

/** > 1 year (365 whole days) since the newest access date. The boundary is not stale. */
export function roleFreshness(role: RoleSlot | null, now: Date, yearMs = 365 * DAY_MS): Freshness {
  const days = (role?.facts ?? [])
    .flatMap((fact) => fact.sources ?? [])
    .map((source) => source.accessed_at?.slice(0, 10))
    .filter((value): value is string => Boolean(value));
  if (days.length === 0) return { asOf: null, stale: false };
  const asOf = days.reduce(maxDate);
  const asOfMs = Date.parse(`${asOf}T00:00:00Z`);
  // Compare whole UTC days: "最近确认" is a day, so 365 days stays fresh even
  // when the page is opened one second after midnight.
  const todayMs = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  return { asOf, stale: todayMs - asOfMs > yearMs };
}
