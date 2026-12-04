-- 0011_search.sql
-- T-013b (CR-015): S-05 search over orgs/persons, including aliases stored as
-- sourced facts (`also_known_as`, subject org|person, object_kinds [], attrs.alias).
--   * pg_trgm is conventionally installed in the `extensions` schema on Supabase;
--     the function's pinned search_path includes it so `similarity()`/`%` resolve
--     whichever schema the extension actually lives in.
--   * ILIKE is the primary matcher (CJK short strings); trigram similarity is the
--     fuzzy fallback for >= 3 characters.
--   * Function EXECUTE defaults to PUBLIC: revoke from public/anon, grant
--     authenticated only. `security invoker` keeps the base-table RLS in force.
-- Renumbered from the reserved 0007 (CR-015); applied after 0010.
begin;

create schema if not exists extensions;
create extension if not exists pg_trgm with schema extensions;

create index if not exists orgs_name_trgm_idx on public.orgs using gin (name gin_trgm_ops);
create index if not exists persons_name_trgm_idx on public.persons using gin (name gin_trgm_ops);
create index if not exists orgs_name_prefix_idx on public.orgs (name text_pattern_ops);
create index if not exists persons_name_prefix_idx on public.persons (name text_pattern_ops);
-- alias facts are looked up by attrs.alias; a partial expression index keeps the
-- trigram scan off the whole facts table.
create index if not exists facts_alias_trgm_idx
  on public.facts using gin ((attrs->>'alias') gin_trgm_ops)
  where predicate_code = 'also_known_as';

create or replace function public.search_entities(p_q text)
returns table (entity_kind text, entity_id uuid, name text, matched_alias text, rank real)
language sql
stable
security invoker
set search_path = public, extensions, pg_temp
as $$
with q as (
  select btrim(coalesce(p_q, '')) as raw
), n as (
  select raw,
         raw || '%' as prefix,
         '%' || raw || '%' as contains,
         length(raw) as len
  from q
  where raw <> ''
), candidates as (
  select 'org'::text as entity_kind, o.id as entity_id, o.name,
         null::text as matched_alias,
         case
           when o.name ilike n.prefix then 4
           when o.name ilike n.contains then 2
           else 1
         end::real as rank
  from public.orgs o, n
  where o.visibility = 'public'
    and (o.name ilike n.contains or (n.len >= 3 and similarity(o.name, n.raw) > 0.25))

  union all

  select 'org', o.id, o.name, f.attrs->>'alias',
         case when f.attrs->>'alias' ilike n.prefix then 3 else 1 end::real
  from public.facts f
  join public.orgs o on o.id = f.subject_id, n
  where f.predicate_code = 'also_known_as'
    and f.subject_kind = 'org'
    and f.status = 'published'
    and f.visibility = 'public'
    and o.visibility = 'public'
    and f.attrs->>'alias' ilike n.contains

  union all

  select 'person', p.id, p.name, alias,
         case when alias ilike n.prefix then 3 else 1 end::real
  from public.persons p
  cross join lateral unnest(coalesce(p.aliases, '{}'::text[])) as alias, n
  where p.visibility = 'public' and alias ilike n.contains

  union all

  select 'person', p.id, p.name, f.attrs->>'alias',
         case when f.attrs->>'alias' ilike n.prefix then 3 else 1 end::real
  from public.facts f
  join public.persons p on p.id = f.subject_id, n
  where f.predicate_code = 'also_known_as'
    and f.subject_kind = 'person'
    and f.status = 'published'
    and f.visibility = 'public'
    and p.visibility = 'public'
    and f.attrs->>'alias' ilike n.contains

  union all

  select 'person', p.id, p.name, null,
         case
           when p.name ilike n.prefix then 4
           when p.name ilike n.contains then 2
           else 1
         end::real
  from public.persons p, n
  where p.visibility = 'public'
    and (p.name ilike n.contains or (n.len >= 3 and similarity(p.name, n.raw) > 0.25))
), best as (
  select distinct on (entity_kind, entity_id) entity_kind, entity_id, name, matched_alias, rank
  from candidates
  order by entity_kind, entity_id, rank desc
)
select entity_kind, entity_id, name, matched_alias, rank
from best
order by rank desc, name
limit 20
$$;

comment on function public.search_entities(text) is
  'S-05 search: orgs/persons by name and by also_known_as alias facts (T-013b/CR-015); ILIKE primary, pg_trgm fuzzy fallback >=3 chars, LIMIT 20.';

revoke execute on function public.search_entities(text) from public, anon;
grant execute on function public.search_entities(text) to authenticated;

commit;
