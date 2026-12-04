-- 0009_person_detail.sql
-- T-024 (CR-010 route ii, CR-012): the S-07 person screen reads one shaping
-- expression shared with org_detail instead of redefining the org contract.
--   * `facts_for(uuid)` gains `attrs` (already stored on facts, never exposed).
--     The whole object is emitted, not `attrs->>'role'` or a flattened title:
--     the registry (000-vocabulary.json) owns the shape, so a new attrs key
--     must render without a migration (FR-009).
--   * `person_detail` mirrors `org_detail`: one public person, its published
--     and disputed facts as JSON. Persons are not in the tree views, so
--     `tree_nodes`/`tree_edges` are untouched by this migration.
-- Grants: a new view in `public` re-triggers Supabase default privileges
-- (anon ALL, authenticated ALL). The block below re-issues the same rule the
-- other views carry; `role_table_grants` must be re-run after applying.
-- `create or replace function` keeps the execute grants from 0008; a
-- `drop function` would destroy them (and org_detail depends on it).
begin;

create or replace function public.facts_for(p_object_id uuid)
returns jsonb
language sql
stable
security invoker
set search_path = public
as $$
  select coalesce(jsonb_agg(
    jsonb_build_object(
      'id', f.id,
      'predicate', f.predicate_code,
      'label_zh', rt.label_zh,
      'label_en', rt.label_en,
      'status', f.status,
      'conflict_key', md5(concat_ws('|',
        f.subject_kind,
        f.subject_id::text,
        f.predicate_code,
        coalesce(f.object_kind, '∅'),
        coalesce(f.object_id::text, '∅'))),
      -- subject end: id/name only when that end is itself public
      'subject_kind', f.subject_kind,
      'subject_id', case f.subject_kind
        when 'org' then (select c.id from public.orgs c
                         where c.id = f.subject_id and c.visibility = 'public')
        when 'person' then (select p.id from public.persons p
                            where p.id = f.subject_id and p.visibility = 'public')
      end,
      'subject_name', case f.subject_kind
        when 'org' then (select c.name from public.orgs c
                         where c.id = f.subject_id and c.visibility = 'public')
        when 'person' then (select p.name from public.persons p
                            where p.id = f.subject_id and p.visibility = 'public')
      end,
      -- object end: same gating; NULL when the fact has no object
      'object_kind', f.object_kind,
      'object_id', case f.object_kind
        when 'org' then (select c.id from public.orgs c
                         where c.id = f.object_id and c.visibility = 'public')
        when 'person' then (select p.id from public.persons p
                            where p.id = f.object_id and p.visibility = 'public')
      end,
      'object_name', case f.object_kind
        when 'org' then (select c.name from public.orgs c
                         where c.id = f.object_id and c.visibility = 'public')
        when 'person' then (select p.name from public.persons p
                            where p.id = f.object_id and p.visibility = 'public')
      end,
      'start_date', f.start_date,
      'start_precision', f.start_precision,
      'end_date', f.end_date,
      'end_precision', f.end_precision,
      'qualifier', f.qualifier,
      'amount', f.amount,
      -- free-form registry-typed extras (FR-013); the role title lives here
      'attrs', f.attrs,
      'certainty', f.certainty,
      'no_source', f.no_source,
      'sources', coalesce((
        select jsonb_agg(jsonb_build_object(
          'title', s.title,
          'url', s.url,
          'kind', s.kind,
          'quote', s.quote,
          'author', s.author,
          'page', s.page,
          'published_at', s.published_at,
          'accessed_at', s.accessed_at,
          'locator', fs.locator
        ) order by s.title)
        from public.fact_sources fs
        join public.sources s on s.id = fs.source_id
        where fs.fact_id = f.id
      ), '[]'::jsonb)
    ) order by f.start_date nulls last, f.id
  ), '[]'::jsonb)
  from public.facts f
  join public.relation_types rt on rt.code = f.predicate_code
  where (f.subject_id = p_object_id or f.object_id = p_object_id)
    and f.status in ('published', 'disputed')
    and f.visibility = 'public';
$$;

comment on function public.facts_for(uuid) is
  'Published/disputed public facts for one org or person, shaped once for S-07: oriented conflict_key (raw triple, pre-visibility), status, subject/object ends gated on public visibility, attrs, sources with author/page/published_at/accessed_at/locator. Used by org_detail and person_detail (T-024).';

create view public.person_detail
  with (security_invoker = true) as
select
  p.id,
  p.name,
  p.aliases,
  p.country_code,
  p.birth_date,
  p.birth_precision,
  p.death_date,
  p.death_precision,
  p.notes,
  public.facts_for(p.id) as facts
from public.persons p
where p.visibility = 'public';

comment on view public.person_detail is
  'One public person + their published and disputed facts as JSON (T-024). Same fact shape as org_detail (facts_for); a person carries no tree edges, so tree_nodes/tree_edges are unaffected. Service/authenticated read model; anon is denied by grant.';

revoke all on public.person_detail from anon;
revoke insert, update, delete, truncate, references, trigger
  on public.person_detail from authenticated;
grant select on public.person_detail to authenticated;

-- re-issue the function grants so a reviewer never has to infer them from 0008
revoke execute on function public.facts_for(uuid) from public, anon;
grant execute on function public.facts_for(uuid) to authenticated, service_role;

commit;
