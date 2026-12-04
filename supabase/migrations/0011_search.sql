-- 0011_search.sql
-- T-013b (CR-015): S-05 search over orgs/persons, including aliases stored as
-- sourced facts (`also_known_as`, subject org|person, object_kinds [], attrs.alias).
--   * pg_trgm is conventionally installed in the `extensions` schema on Supabase;
--     `set local search_path` before the indexes lets the unqualified
--     `gin_trgm_ops` resolve whichever schema actually holds the extension, and
--     the function's pinned path includes both `public` and `extensions`.
--   * ILIKE is the primary matcher (CJK short strings); trigram similarity is the
--     fuzzy fallback for >= 3 characters, on names AND alias facts.
--   * LIKE metacharacters in the query are escaped, so "%"/"_" search literally.
--   * The two `text_pattern_ops` prefix indexes are gone: they serve LIKE, never
--     ILIKE, so they could never be used by this function.
--   * Function EXECUTE defaults to PUBLIC: revoke from public/anon, grant
--     authenticated only. `security invoker` keeps the base-table RLS in force.
-- Renumbered from the reserved 0007 (CR-015); applied after 0010.
begin;

create schema if not exists extensions;
create extension if not exists pg_trgm with schema extensions;
-- `security invoker` + a pinned search_path means the caller needs USAGE on the
-- schema that holds pg_trgm; do not rely on the platform's default grant.
grant usage on schema extensions to authenticated;

-- Resolve unqualified operator classes against whichever schema holds pg_trgm.
set local search_path = public, extensions, pg_temp;

drop index if exists public.orgs_name_prefix_idx;
drop index if exists public.persons_name_prefix_idx;

create index if not exists orgs_name_trgm_idx on public.orgs using gin (name gin_trgm_ops);
create index if not exists persons_name_trgm_idx on public.persons using gin (name gin_trgm_ops);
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
         replace(replace(replace(raw, '\', '\\'), '%', '\%'), '_', '\_') as esc,
         length(raw) as len
  from q
  where raw <> ''
), p as (
  select raw, esc, len, esc || '%' as prefix, '%' || esc || '%' as contains from n
), candidates as (
  select 'org'::text as entity_kind, o.id as entity_id, o.name,
         null::text as matched_alias,
         case
           when o.name ilike p.prefix escape '\' then 4
           when o.name ilike p.contains escape '\' then 2
           else 1
         end::real as rank
  from public.orgs o, p
  where o.visibility = 'public'
    and (o.name ilike p.contains escape '\' or (p.len >= 3 and similarity(o.name, p.raw) > 0.25))

  union all

  select 'org', o.id, o.name, f.attrs->>'alias',
         case when f.attrs->>'alias' ilike p.prefix escape '\' then 3 else 1 end::real
  from public.facts f
  join public.orgs o on o.id = f.subject_id, p
  where f.predicate_code = 'also_known_as'
    and f.subject_kind = 'org'
    and f.status = 'published'
    and f.visibility = 'public'
    and o.visibility = 'public'
    and (f.attrs->>'alias' ilike p.contains escape '\'
         or (p.len >= 3 and similarity(f.attrs->>'alias', p.raw) > 0.35))

  union all

  select 'person', p2.id, p2.name, alias,
         case when alias ilike p.prefix escape '\' then 3 else 1 end::real
  from public.persons p2
  cross join lateral unnest(coalesce(p2.aliases, '{}'::text[])) as alias, p
  where p2.visibility = 'public'
    and (alias ilike p.contains escape '\' or (p.len >= 3 and similarity(alias, p.raw) > 0.35))

  union all

  select 'person', p2.id, p2.name, f.attrs->>'alias',
         case when f.attrs->>'alias' ilike p.prefix escape '\' then 3 else 1 end::real
  from public.facts f
  join public.persons p2 on p2.id = f.subject_id, p
  where f.predicate_code = 'also_known_as'
    and f.subject_kind = 'person'
    and f.status = 'published'
    and f.visibility = 'public'
    and p2.visibility = 'public'
    and (f.attrs->>'alias' ilike p.contains escape '\'
         or (p.len >= 3 and similarity(f.attrs->>'alias', p.raw) > 0.35))

  union all

  select 'person', p2.id, p2.name, null,
         case
           when p2.name ilike p.prefix escape '\' then 4
           when p2.name ilike p.contains escape '\' then 2
           else 1
         end::real
  from public.persons p2, p
  where p2.visibility = 'public'
    and (p2.name ilike p.contains escape '\' or (p.len >= 3 and similarity(p2.name, p.raw) > 0.25))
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
  'S-05 search over public orgs/persons by name and sourced alias facts (T-013b/CR-015); ILIKE primary, trigram fallback, LIMIT 20.';

revoke execute on function public.search_entities(text) from public, anon;
grant execute on function public.search_entities(text) to authenticated;

commit;
