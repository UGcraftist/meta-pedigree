import { supabase } from './supabase';
import { toTreeData, type TreeData } from './treeData';
import type { AppUserRow, OrgDetailRow, PersonDetailRow, RelationEdgeRow, TreeEdgeRow, TreeNodeRow } from './types';

export type { TreeData } from './treeData';

export class ApiError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ApiError';
  }
}

/** Current app_users row; null when the signed-in account is not provisioned. */
export async function fetchAppUser(): Promise<AppUserRow | null> {
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return null;
  const { data, error } = await supabase.from('app_users').select('id,email').eq('id', auth.user.id).maybeSingle();
  if (error) throw new ApiError(`读取 app_users 失败: ${error.message}`);
  if (!data) return null;
  return {
    ...(data as { id: string; email: string }),
    role: (auth.user.app_metadata?.role as string | undefined) ?? undefined,
  };
}

export async function fetchTree(): Promise<TreeData> {
  const [nodes, edges] = await Promise.all([
    supabase.from('tree_nodes').select('*').order('name'),
    supabase.from('tree_edges').select('*'),
  ]);
  if (nodes.error) throw new ApiError(`读取 tree_nodes 失败: ${nodes.error.message}`);
  if (edges.error) throw new ApiError(`读取 tree_edges 失败: ${edges.error.message}`);
  return toTreeData((nodes.data ?? []) as TreeNodeRow[], edges.data as TreeEdgeRow[]);
}

/**
 * One org with its published and disputed facts and sources, for the S-07 detail drawer
 * (T-006). Returns null when the id is unknown or hidden by RLS — the caller
 * must not guess another object (ux.md, URL state).
 */
export async function fetchOrgDetail(id: string): Promise<OrgDetailRow | null> {
  const { data, error } = await supabase.from('org_detail').select('*').eq('id', id).maybeSingle();
  if (error) throw new ApiError(`读取 org_detail 失败: ${error.message}`);
  return (data as OrgDetailRow | null) ?? null;
}

export interface SearchHitRow {
  entity_kind: 'org' | 'person';
  entity_id: string;
  name: string;
  matched_alias: string | null;
  rank: number;
}

/** S-05 search (T-013b): orgs/persons by name and sourced alias facts. */
export async function searchEntities(query: string): Promise<SearchHitRow[]> {
  const q = query.trim();
  if (q === '') return [];
  const { data, error } = await supabase.rpc('search_entities', { p_q: q });
  if (error) throw new ApiError(`搜索失败: ${error.message}`);
  return (data ?? []) as SearchHitRow[];
}

export interface OrgFactFacetRow {
  subject_id: string;
  certainty: string | null;
  /** facts.no_source is the column facts_for uses; do not re-derive it. */
  no_source: boolean;
}

/** Published org-subject facts for the confidence/source axes (T-013b). */
export async function fetchOrgFactFacets(): Promise<OrgFactFacetRow[]> {
  const rows: OrgFactFacetRow[] = [];
  const page = 500;
  for (let offset = 0; ; offset += page) {
    const { data, error } = await supabase
      .from('facts')
      .select('subject_id,certainty,no_source')
      .eq('subject_kind', 'org')
      .neq('predicate_code', 'also_known_as')
      .in('status', ['published', 'disputed'])
      .eq('visibility', 'public')
      .order('id')
      .range(offset, offset + page - 1);
    if (error) throw new ApiError(`读取 facts 失败: ${error.message}`);
    const batch = (data ?? []) as OrgFactFacetRow[];
    rows.push(...batch);
    if (batch.length < page) break;
  }
  return rows;
}

export interface RelationTypeMetaRow {
  code: string;
  label_zh: string | null;
  label_en: string | null;
  implied_parent: boolean;
  subject_kinds: string[] | null;
  object_kinds: string[] | null;
  is_active: boolean;
  parent_end: 'subject' | 'object';
}

/** Registry metadata for the network legend (T-012/CR-014); editor session only. */
export async function fetchRelationTypes(): Promise<RelationTypeMetaRow[]> {
  const { data, error } = await supabase
    .from('relation_types')
    .select('code,label_zh,label_en,implied_parent,parent_end,subject_kinds,object_kinds,is_active');
  if (error) return [];
  return (data ?? []) as RelationTypeMetaRow[];
}

/** Every published, public org→org relation for the S-04 network (T-012/CR-014). */
export async function fetchRelationEdges(): Promise<RelationEdgeRow[]> {
  // PostgREST caps a response (Supabase default 1000 rows); page so the
  // 1,500-relation scale state is not silently truncated (FR-026/T-020).
  const rows: RelationEdgeRow[] = [];
  const page = 500;
  for (let offset = 0; ; offset += page) {
    const { data, error } = await supabase
      .from('relation_edges')
      .select('*')
      .order('fact_id')
      .range(offset, offset + page - 1);
    if (error) throw new ApiError(`读取 relation_edges 失败: ${error.message}`);
    const batch = (data ?? []) as RelationEdgeRow[];
    rows.push(...batch);
    if (batch.length < page) break;
  }
  return rows;
}

/**
 * One person with their published and disputed facts (T-024), same fact shape
 * as org_detail. Returns null for an unknown id or a person hidden by RLS.
 */
export async function fetchPersonDetail(id: string): Promise<PersonDetailRow | null> {
  const { data, error } = await supabase.from('person_detail').select('*').eq('id', id).maybeSingle();
  if (error) throw new ApiError(`读取 person_detail 失败: ${error.message}`);
  return (data as PersonDetailRow | null) ?? null;
}

export interface RelationTypeRow {
  code: string;
  subject_kinds: string[] | null;
  object_kinds: string[] | null;
  attrs_schema: { properties?: Record<string, unknown> } | null;
}

/**
 * A role predicate: accepts person → org and has an `attrs.role` key (FR-009).
 * Kinds are asymmetric (data-model.md:35-36, 0006_write_rpc.sql:154-166):
 * an empty `subject_kinds` means any subject kind, while an empty
 * `object_kinds` means the relation has no object at all (e.g. `founded`) —
 * it never means "any object".
 */
export function isRolePredicate(rt: RelationTypeRow): boolean {
  const subjects = rt.subject_kinds ?? [];
  const objects = rt.object_kinds ?? [];
  return (
    (subjects.length === 0 || subjects.includes('person')) &&
    objects.includes('org') &&
    Boolean(rt.attrs_schema?.properties?.role)
  );
}

let rolePredicateCache: Set<string> | null = null;

/**
 * Role facts are registry-driven (FR-009), not hard-coded to `worked_at`: a
 * predicate is a role when it accepts person → org and its attrs schema has a
 * `role` key. Fetched once per session; `relation_types` is select-granted to
 * `authenticated` and already joins inside the views.
 */
export async function fetchRolePredicates(): Promise<Set<string>> {
  if (rolePredicateCache !== null) return rolePredicateCache;
  const { data, error } = await supabase.from('relation_types').select('code,subject_kinds,object_kinds,attrs_schema');
  if (error) throw new ApiError(`读取 relation_types 失败: ${error.message}`);
  const set = new Set(((data ?? []) as RelationTypeRow[]).filter(isRolePredicate).map((rt) => rt.code));
  // An empty set is what a non-editor session gets from the RLS-gated table;
  // caching it would hide every role for the rest of the tab even after the
  // session gains the right. Only a resolved, non-empty answer is cached.
  if (set.size > 0) rolePredicateCache = set;
  return set;
}

// ── S-10 entry station (T-014a) ──────────────────────────────────────────────

export interface AuditRow {
  id: number;
  actor_email: string | null;
  entity?: string;
  entity_id?: string | null;
  action: string;
  summary: Record<string, unknown>;
  at: string;
}

async function rpc<T>(name: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(name, args);
  if (error) throw new ApiError(error.message);
  return data as T;
}

/** Create or revise an org and its sourced founded fact; returns the org id. */
export function upsertOrg(payload: Record<string, unknown>): Promise<string> {
  return rpc<string>('upsert_org', { payload });
}

export function upsertPerson(payload: Record<string, unknown>): Promise<string> {
  return rpc<string>('upsert_person', { payload });
}

export function upsertRelationType(payload: Record<string, unknown>): Promise<string> {
  return rpc<string>('upsert_relation_type', { payload });
}

export function upsertSource(payload: Record<string, unknown>): Promise<string> {
  return rpc<string>('upsert_source', { payload });
}

/** Draft fact via the 0006 write path; the station then publishes it. */
export function upsertFact(payload: Record<string, unknown>): Promise<string> {
  return rpc<string>('upsert_fact', { payload });
}

export function submitFact(factId: string): Promise<void> {
  return rpc<void>('submit_fact', { p_fact: factId });
}

/** published ↔ disputed (FR-005); editor only. */
export function setFactStatus(factId: string, status: 'published' | 'disputed', reason: string | null): Promise<void> {
  return rpc<void>('set_fact_status', { p_fact: factId, p_status: status, p_reason: reason });
}

/** Editor-only row read: the public views hide `visibility='hidden'`, but an
 * editor must be able to load such a row again (T-014b edit form). */
export async function fetchEditorOrgRow(id: string): Promise<{
  id: string;
  name: string;
  kind: string;
  country_code: string | null;
  founded_date: string | null;
  visibility: 'public' | 'hidden';
} | null> {
  const { data, error } = await supabase
    .from('orgs')
    .select('id,name,kind,country_code,founded_date,visibility')
    .eq('id', id)
    .maybeSingle();
  if (error) throw new ApiError(`读取组织失败: ${error.message}`);
  return (data as never) ?? null;
}

export async function fetchEditorPersonRow(id: string): Promise<{
  id: string;
  name: string;
  country_code: string | null;
  birth_date: string | null;
  death_date: string | null;
  visibility: 'public' | 'hidden';
} | null> {
  const { data, error } = await supabase
    .from('persons')
    .select('id,name,country_code,birth_date,death_date,visibility')
    .eq('id', id)
    .maybeSingle();
  if (error) throw new ApiError(`读取人物失败: ${error.message}`);
  return (data as never) ?? null;
}

/** History of an org/person row itself (field edits), newest first. */
export async function fetchEntityHistory(entity: 'org' | 'person', id: string): Promise<AuditRow[]> {
  const { data, error } = await supabase
    .from('audit_log')
    .select('id,actor_email,action,summary,at')
    .eq('entity', entity)
    .eq('entity_id', id)
    .order('at', { ascending: false })
    .limit(50);
  if (error) throw new ApiError(`读取编辑历史失败: ${error.message}`);
  return (data ?? []) as AuditRow[];
}

/** Per-object history (FR-007): audit rows for the object's facts, newest first. */
export async function fetchFactHistory(factIds: string[]): Promise<AuditRow[]> {
  if (factIds.length === 0) return [];
  const { data, error } = await supabase
    .from('audit_log')
    .select('id,actor_email,action,summary,at')
    .eq('entity', 'fact')
    .in('entity_id', factIds)
    .order('at', { ascending: false })
    .limit(50);
  if (error) throw new ApiError(`读取编辑历史失败: ${error.message}`);
  return (data ?? []) as AuditRow[];
}

// ── S-10 edit half (T-014b) ─────────────────────────────────────────────────

/** Same-name candidates for the org form; never auto-merged (FR-014). */
export async function fetchOrgCandidates(name: string): Promise<{ id: string; name: string; kind: string }[]> {
  const q = name.trim();
  if (q === '') return [];
  // Same-name decision candidates are exact-name matches (FR-014), not a
  // substring search; no LIKE metacharacter can slip in.
  const { data, error } = await supabase.from('orgs').select('id,name,kind').eq('name', q).limit(10);
  if (error) throw new ApiError(`读取同名候选失败: ${error.message}`);
  return (data ?? []) as { id: string; name: string; kind: string }[];
}

/** Latest audit entries across entities; the global audit tab (T-014b). */
export async function fetchRecentAudit(limit = 50): Promise<AuditRow[]> {
  const { data, error } = await supabase
    .from('audit_log')
    .select('id,actor_email,entity,entity_id,action,summary,at')
    .order('at', { ascending: false })
    .limit(limit);
  if (error) throw new ApiError(`读取审计失败: ${error.message}`);
  return (data ?? []) as AuditRow[];
}

/** Record a same-name decision without merging rows (FR-014/CR-016). */
export function recordMergeDecision(
  candidates: string[],
  sourceId: string,
  decision: 'keep_separate' | 'merge_later',
): Promise<number> {
  return rpc<number>('record_merge_decision', {
    p_candidates: candidates,
    p_source_id: sourceId,
    p_decision: decision,
  });
}

export function upsertStanceAxis(payload: Record<string, unknown>): Promise<string> {
  return rpc<string>('upsert_stance_axis', { payload });
}

export function upsertStance(payload: Record<string, unknown>): Promise<string> {
  return rpc<string>('upsert_stance', { payload });
}

// ── S-10 stance list (T-017a) ──────────────────────────────────────────────

export interface StanceSourceRow {
  title: string;
  url: string | null;
  licence: string | null;
}

export interface StanceRow {
  id: string;
  party_org_id: string;
  axis_code: string;
  value: number;
  status: string;
  visibility: string;
  notes: string | null;
  sources: StanceSourceRow[];
}

/** Editor-read stance list for one party/org (0014; S-10 立场 tab). */
export async function fetchStances(partyOrgId: string): Promise<StanceRow[]> {
  const id = partyOrgId.trim();
  if (id === '') return [];
  const { data, error } = await supabase
    .from('stances')
    .select('id,party_org_id,axis_code,value,status,visibility,notes,stance_sources(locator,sources(title,url,licence))')
    .eq('party_org_id', id)
    .order('axis_code');
  if (error) throw new ApiError(`读取立场失败: ${error.message}`);
  return (data ?? []).map((row: Record<string, unknown>) => {
    const links = (row.stance_sources ?? []) as { sources?: StanceSourceRow | StanceSourceRow[] }[];
    return {
      id: row.id as string,
      party_org_id: row.party_org_id as string,
      axis_code: row.axis_code as string,
      value: Number(row.value),
      status: row.status as string,
      visibility: row.visibility as string,
      notes: (row.notes as string | null) ?? null,
      sources: links
        .map((link) => (Array.isArray(link.sources) ? link.sources[0] : link.sources))
        .filter((s): s is StanceSourceRow => Boolean(s)),
    };
  });
}
