-- 0012_entry_rpc.sql — S-10 editor entry station (T-014a, CR-016)
--
-- One migration for the write surface T-013b's plan assigned here:
--   * relation_types.parent_end makes the pedigree polarity registry-driven
--     (0003 hardcoded split_from/controlled_by/merged_into); tree_edges and
--     tree_nodes are redefined from it and their grants re-issued.
--   * upsert_org / upsert_person / upsert_relation_type / upsert_source create
--     or revise the nouns the write RPCs of 0006 never covered.
--   * set_fact_status is the disputed path (FR-005/007): published ↔ disputed
--     only, with an audit row.
--   * a facts audit trigger records editor changes as {field:{from,to}} so the
--     drawer can render history on the object (FR-007); seeding (no JWT) is not
--     audited.
-- Editor-only SECURITY DEFINER functions with a pinned search_path; grants
-- follow 0011 (revoke public/anon first). Owner pastes in the SQL editor.
-- Renumbered in the data-model ledger only (CR-016: the plan names it entry_rpc).

begin;

-- The UI gate allows editor and admin; keep the database predicate in step.
create or replace function public.is_editor() returns boolean
language sql
stable
as $$
  select coalesce(auth.jwt() -> 'app_metadata' ->> 'role', '') in ('editor', 'admin');
$$;

-- ── Registry polarity ───────────────────────────────────────────────────────

alter table public.relation_types
  add column if not exists parent_end text not null default 'subject'
  check (parent_end in ('subject', 'object'));

update public.relation_types set parent_end = 'object'
where code in ('split_from', 'controlled_by', 'merged_into') and parent_end = 'subject';
-- Never rewrite a code a curator registered later (T-014b adds types at runtime);
-- the column default 'subject' covers everything else.

comment on column public.relation_types.parent_end is
  'Which fact end is the parent in the pedigree (T-014a/CR-016); replaces the 0003 code list.';

drop view if exists public.tree_nodes;
drop view if exists public.tree_edges;

create view public.tree_edges
  with (security_invoker = true) as
select
  f.id              as fact_id,
  case when rt.parent_end = 'object' then f.object_id else f.subject_id end as parent_org_id,
  case when rt.parent_end = 'object' then f.subject_id else f.object_id end as child_org_id,
  f.predicate_code,
  f.start_date      as relation_date,
  f.start_precision,
  f.end_date,
  f.end_precision,
  f.qualifier,
  f.amount
from public.facts f
join public.relation_types rt on rt.code = f.predicate_code
where f.subject_kind = 'org'
  and f.object_kind = 'org'
  and f.status = 'published'
  and f.visibility = 'public'
  and rt.implied_parent
  and rt.is_active;

create view public.tree_nodes
  with (security_invoker = true) as
with recursive walk (id, depth) as (
  select o.id, 0
  from public.orgs o
  where not exists (select 1 from public.tree_edges e where e.child_org_id = o.id)
  union all
  select e.child_org_id, walk.depth + 1
  from walk
  join public.tree_edges e on e.parent_org_id = walk.id
  where walk.depth < 20
),
best_depth as (
  select id, min(depth) as depth from walk group by id
)
select
  o.id, o.name, o.kind, o.country_code, o.founded_date, o.founded_precision,
  bd.depth,
  (bd.depth = 0) as is_root,
  (select count(*) from public.tree_edges e where e.parent_org_id = o.id) as child_count,
  (select count(*) from public.tree_edges e where e.child_org_id = o.id) as parent_count
from public.orgs o
left join best_depth bd on bd.id = o.id
where o.visibility = 'public';

comment on view public.tree_edges is
  'Published pedigree edges, normalized from relation_types.parent_end; base-table RLS applies (security_invoker).';
comment on view public.tree_nodes is
  'Public orgs with min-depth from the root set (best_depth), plus child/parent counts; base-table RLS applies.';

-- Re-issue the grants the drop destroyed; Supabase's defaults would leave more
-- than SELECT on a recreated view, so strip authenticated first.
revoke all on public.tree_edges from public, anon, authenticated;
revoke all on public.tree_nodes from public, anon, authenticated;
grant select on public.tree_edges to authenticated;
grant select on public.tree_nodes to authenticated;

-- ── Fact history (FR-007) ───────────────────────────────────────────────────

create or replace function public.facts_audit() returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_summary jsonb := '{}'::jsonb;
begin
  -- Seeding/service writes have no JWT actor; they are not editor history.
  if auth.uid() is null then
    return case when TG_OP = 'DELETE' then old else new end;
  end if;
  if TG_OP = 'INSERT' then
    -- Creation is covered by the publish/merge rows; auditing it here would
    -- double-count the write probe's "one row per publish" contract.
    return new;
  end if;
  -- submit_fact writes its own publish row (0006); do not duplicate it here.
  if old.status is distinct from new.status
     and not (old.status in ('draft', 'in_review') and new.status = 'published') then
    v_summary := v_summary || jsonb_build_object('status', jsonb_build_object('from', old.status, 'to', new.status));
  end if;
  if old.predicate_code is distinct from new.predicate_code then
    v_summary := v_summary || jsonb_build_object('predicate_code', jsonb_build_object('from', old.predicate_code, 'to', new.predicate_code));
  end if;
  if old.subject_id is distinct from new.subject_id then
    v_summary := v_summary || jsonb_build_object('subject_id', jsonb_build_object('from', old.subject_id, 'to', new.subject_id));
  end if;
  if old.object_id is distinct from new.object_id then
    v_summary := v_summary || jsonb_build_object('object_id', jsonb_build_object('from', old.object_id, 'to', new.object_id));
  end if;
  if old.start_date is distinct from new.start_date then
    v_summary := v_summary || jsonb_build_object('start_date', jsonb_build_object('from', old.start_date, 'to', new.start_date));
  end if;
  if old.end_date is distinct from new.end_date then
    v_summary := v_summary || jsonb_build_object('end_date', jsonb_build_object('from', old.end_date, 'to', new.end_date));
  end if;
  if old.certainty is distinct from new.certainty then
    v_summary := v_summary || jsonb_build_object('certainty', jsonb_build_object('from', old.certainty, 'to', new.certainty));
  end if;
  if old.no_source is distinct from new.no_source then
    v_summary := v_summary || jsonb_build_object('no_source', jsonb_build_object('from', old.no_source, 'to', new.no_source));
  end if;
  if v_summary <> '{}'::jsonb then
    insert into public.audit_log (actor_id, actor_email, entity, entity_id, action, summary)
    values (auth.uid(), nullif(auth.jwt() ->> 'email', ''), 'fact', new.id, 'update', v_summary);
  end if;
  return new;
end;
$$;

drop trigger if exists facts_audit on public.facts;
create trigger facts_audit
  after insert or update on public.facts
  for each row execute function public.facts_audit();

-- ── Shared source / audit helpers ───────────────────────────────────────────

create or replace function public.entry_sources(p_fact uuid, p_sources jsonb, p_no_source boolean)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_src jsonb;
  v_url text;
  v_sid uuid;
begin
  if p_sources is not null and jsonb_typeof(p_sources) = 'array' then
    for v_src in select * from jsonb_array_elements(p_sources) loop
    v_url := public.normalize_url(nullif(v_src ->> 'url', ''));
    v_sid := null;
    if v_url is null then
      continue;
    end if;
    if v_url is not null then
      select id into v_sid from public.sources where url = v_url order by created_at, id limit 1;
    end if;
    if v_sid is null then
      insert into public.sources (kind, title, author, url, page, quote, published_at, accessed_at)
      values (
        coalesce(nullif(v_src ->> 'kind', '')::public.source_kind, 'article'),
        coalesce(nullif(v_src ->> 'title', ''), v_url, 'untitled'),
        nullif(v_src ->> 'author', ''), v_url,
        nullif(v_src ->> 'page', ''), nullif(v_src ->> 'quote', ''),
        nullif(v_src ->> 'published_at', '')::date,
        nullif(v_src ->> 'accessed_at', '')::timestamptz
      ) returning id into v_sid;
    end if;
      insert into public.fact_sources (fact_id, source_id, locator)
      values (p_fact, v_sid, nullif(v_src ->> 'locator', ''))
      on conflict (fact_id, source_id) do nothing;
    end loop;
  end if;
  if not p_no_source
     and not exists (select 1 from public.fact_sources where fact_id = p_fact) then
    raise exception 'fact % needs a source or no_source=true', p_fact using errcode = '23514';
  end if;
end;
$$;

-- ── upsert_org ──────────────────────────────────────────────────────────────

create or replace function public.upsert_org(payload jsonb) returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_id uuid := nullif(payload ->> 'id', '')::uuid;
  v_old public.orgs;
  v_new public.orgs;
  v_name text := btrim(coalesce(payload ->> 'name', ''));
  v_kind public.org_kind := coalesce(nullif(payload ->> 'kind', '')::public.org_kind, 'company');
  v_country text := nullif(payload ->> 'country_code', '');
  v_founded date := nullif(payload ->> 'founded_date', '')::date;
  v_founded_prec public.date_precision := coalesce(nullif(payload ->> 'founded_precision', '')::public.date_precision,
    case when v_founded is null then 'unknown'::public.date_precision else 'year'::public.date_precision end);
  v_dissolved date := nullif(payload ->> 'dissolved_date', '')::date;
  v_dissolved_prec public.date_precision := coalesce(nullif(payload ->> 'dissolved_precision', '')::public.date_precision,
    case when v_dissolved is null then 'unknown'::public.date_precision else 'year'::public.date_precision end);
  v_visibility public.visibility := nullif(payload ->> 'visibility', '')::public.visibility;
  v_notes text := nullif(payload ->> 'notes', '');
  v_has_notes boolean := payload ? 'notes';
  v_no_source boolean := coalesce((payload ->> 'no_source')::boolean, false);
  v_fact uuid;
  v_fact_date date;
  v_summary jsonb := '{}'::jsonb;
begin
  if not public.is_editor() then
    raise exception 'editor role required' using errcode = '42501';
  end if;
  perform public.ensure_app_user();
  if v_name = '' then
    raise exception 'org name is required' using errcode = '23514';
  end if;
  if v_country is not null and v_country !~ '^[A-Z]{2}$' then
    raise exception 'country_code must be two uppercase letters' using errcode = '23514';
  end if;

  if v_id is not null then
    select * into v_old from public.orgs where id = v_id;
    if not found then
      raise exception 'dangling org %', v_id using errcode = '23503';
    end if;
    update public.orgs set
      name = v_name,
      kind = case when payload ? 'kind' then v_kind else kind end,
      country_code = case when payload ? 'country_code' then v_country else country_code end,
      founded_date = case when payload ? 'founded_date' then v_founded else founded_date end,
      founded_precision = case when payload ? 'founded_date' then v_founded_prec else founded_precision end,
      dissolved_date = case when payload ? 'dissolved_date' then v_dissolved else dissolved_date end,
      dissolved_precision = case when payload ? 'dissolved_date' then v_dissolved_prec else dissolved_precision end,
      visibility = coalesce(v_visibility, visibility),
      notes = case when v_has_notes then v_notes else notes end,
      updated_at = now()
    where id = v_id;
    select * into v_new from public.orgs where id = v_id;
    if v_old.name is distinct from v_new.name then
      v_summary := v_summary || jsonb_build_object('name', jsonb_build_object('from', v_old.name, 'to', v_new.name));
    end if;
    if v_old.kind is distinct from v_new.kind then
      v_summary := v_summary || jsonb_build_object('kind', jsonb_build_object('from', v_old.kind, 'to', v_new.kind));
    end if;
    if v_old.country_code is distinct from v_new.country_code then
      v_summary := v_summary || jsonb_build_object('country_code', jsonb_build_object('from', v_old.country_code, 'to', v_new.country_code));
    end if;
    if v_old.founded_date is distinct from v_new.founded_date then
      v_summary := v_summary || jsonb_build_object('founded_date', jsonb_build_object('from', v_old.founded_date, 'to', v_new.founded_date));
    end if;
    if v_old.dissolved_date is distinct from v_new.dissolved_date then
      v_summary := v_summary || jsonb_build_object('dissolved_date', jsonb_build_object('from', v_old.dissolved_date, 'to', v_new.dissolved_date));
    end if;
    if v_old.visibility is distinct from v_new.visibility then
      v_summary := v_summary || jsonb_build_object('visibility', jsonb_build_object('from', v_old.visibility, 'to', v_new.visibility));
    end if;
    if v_summary <> '{}'::jsonb then
      insert into public.audit_log (actor_id, actor_email, entity, entity_id, action, summary)
      values (auth.uid(), nullif(auth.jwt() ->> 'email', ''), 'org', v_id, 'update'::public.audit_action, v_summary);
    end if;
  else
    insert into public.orgs (name, kind, country_code, founded_date, founded_precision,
      dissolved_date, dissolved_precision, visibility, notes)
    values (v_name, v_kind, v_country, v_founded, v_founded_prec,
      v_dissolved, v_dissolved_prec, coalesce(v_visibility, 'public'), v_notes)
    returning id into v_id;
    insert into public.audit_log (actor_id, actor_email, entity, entity_id, action, summary)
    values (auth.uid(), nullif(auth.jwt() ->> 'email', ''), 'org', v_id, 'create',
            jsonb_build_object('name', v_name, 'kind', v_kind));
  end if;

  -- FR-008: one sourced founded fact keeps the time position authoritative.
  -- Only a payload that carries founded_date may create/change/clear it; a
  -- name-only revise must not supersede the sourced fact.
  if payload ? 'founded_date' and v_founded is null then
    update public.facts set status = 'superseded', updated_at = now()
    where subject_kind = 'org' and subject_id = v_id and predicate_code = 'founded'
      and status in ('published', 'disputed');
  end if;
  if payload ? 'founded_date' and v_founded is not null then
    if not v_no_source then
      select id, start_date into v_fact, v_fact_date from public.facts
      where subject_kind = 'org' and subject_id = v_id and predicate_code = 'founded'
        and status = 'published'
      order by created_at, id limit 1;
      if v_fact is null
         or v_fact_date is distinct from v_founded
         or not exists (select 1 from public.fact_sources where fact_id = v_fact) then
        if coalesce(jsonb_typeof(payload -> 'sources') = 'array'
                    and exists (
                      select 1 from jsonb_array_elements(payload -> 'sources') e
                      where nullif(e ->> 'url', '') is not null
                    ), false) is not true then
          raise exception 'a founded date needs a source (or no_source=true)' using errcode = '23514';
        end if;
      end if;
    end if;
    select id into v_fact from public.facts
    where subject_kind = 'org' and subject_id = v_id and predicate_code = 'founded'
      and status = 'published'
    order by created_at, id limit 1;
    if v_fact is null then
      insert into public.facts (subject_kind, subject_id, predicate_code,
        start_date, start_precision, certainty, qualifier, visibility, no_source, status, created_by)
      values ('org', v_id, 'founded', v_founded, v_founded_prec, 'exact', 'exact',
        coalesce(v_visibility, 'public'), v_no_source, 'published', auth.uid())
      returning id into v_fact;
      perform public.entry_sources(v_fact, payload -> 'sources', v_no_source);
      insert into public.audit_log (actor_id, actor_email, entity, entity_id, action, summary)
      values (auth.uid(), nullif(auth.jwt() ->> 'email', ''), 'fact', v_fact, 'publish',
              jsonb_build_object('start_date', v_founded, 'no_source', v_no_source));
    else
      update public.facts set
        start_date = v_founded, start_precision = v_founded_prec,
        visibility = coalesce(v_visibility, visibility), no_source = v_no_source
      where id = v_fact;
      perform public.entry_sources(v_fact, payload -> 'sources', v_no_source);
    end if;
  end if;

  return v_id;
end;
$$;

-- ── upsert_person ───────────────────────────────────────────────────────────

create or replace function public.upsert_person(payload jsonb) returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_id uuid := nullif(payload ->> 'id', '')::uuid;
  v_old public.persons;
  v_new public.persons;
  v_name text := btrim(coalesce(payload ->> 'name', ''));
  v_country text := nullif(payload ->> 'country_code', '');
  v_birth date := nullif(payload ->> 'birth_date', '')::date;
  v_birth_prec public.date_precision := coalesce(nullif(payload ->> 'birth_precision', '')::public.date_precision,
    case when v_birth is null then 'unknown'::public.date_precision else 'year'::public.date_precision end);
  v_death date := nullif(payload ->> 'death_date', '')::date;
  v_death_prec public.date_precision := coalesce(nullif(payload ->> 'death_precision', '')::public.date_precision,
    case when v_death is null then 'unknown'::public.date_precision else 'year'::public.date_precision end);
  v_visibility public.visibility := nullif(payload ->> 'visibility', '')::public.visibility;
  v_notes text := nullif(payload ->> 'notes', '');
  v_has_notes boolean := payload ? 'notes';
  v_summary jsonb := '{}'::jsonb;
begin
  if not public.is_editor() then
    raise exception 'editor role required' using errcode = '42501';
  end if;
  perform public.ensure_app_user();
  if v_name = '' then
    raise exception 'person name is required' using errcode = '23514';
  end if;
  if v_country is not null and v_country !~ '^[A-Z]{2}$' then
    raise exception 'country_code must be two uppercase letters' using errcode = '23514';
  end if;
  if v_id is not null then
    select * into v_old from public.persons where id = v_id;
    if not found then
      raise exception 'dangling person %', v_id using errcode = '23503';
    end if;
    update public.persons set
      name = v_name,
      country_code = case when payload ? 'country_code' then v_country else country_code end,
      birth_date = case when payload ? 'birth_date' then v_birth else birth_date end,
      birth_precision = case when payload ? 'birth_date' then v_birth_prec else birth_precision end,
      death_date = case when payload ? 'death_date' then v_death else death_date end,
      death_precision = case when payload ? 'death_date' then v_death_prec else death_precision end,
      visibility = coalesce(v_visibility, visibility),
      notes = case when v_has_notes then v_notes else notes end,
      updated_at = now()
    where id = v_id;
    select * into v_new from public.persons where id = v_id;
    if v_old.name is distinct from v_new.name then
      v_summary := v_summary || jsonb_build_object('name', jsonb_build_object('from', v_old.name, 'to', v_new.name));
    end if;
    if v_old.country_code is distinct from v_new.country_code then
      v_summary := v_summary || jsonb_build_object('country_code', jsonb_build_object('from', v_old.country_code, 'to', v_new.country_code));
    end if;
    if v_old.birth_date is distinct from v_new.birth_date then
      v_summary := v_summary || jsonb_build_object('birth_date', jsonb_build_object('from', v_old.birth_date, 'to', v_new.birth_date));
    end if;
    if v_old.death_date is distinct from v_new.death_date then
      v_summary := v_summary || jsonb_build_object('death_date', jsonb_build_object('from', v_old.death_date, 'to', v_new.death_date));
    end if;
    if v_old.visibility is distinct from v_new.visibility then
      v_summary := v_summary || jsonb_build_object('visibility', jsonb_build_object('from', v_old.visibility, 'to', v_new.visibility));
    end if;
    if v_summary <> '{}'::jsonb then
      insert into public.audit_log (actor_id, actor_email, entity, entity_id, action, summary)
      values (auth.uid(), nullif(auth.jwt() ->> 'email', ''), 'person', v_id, 'update', v_summary);
    end if;
  else
    insert into public.persons (name, country_code, birth_date, birth_precision,
      death_date, death_precision, visibility, notes)
    values (v_name, v_country, v_birth, v_birth_prec, v_death, v_death_prec,
      coalesce(v_visibility, 'public'), v_notes)
    returning id into v_id;
    insert into public.audit_log (actor_id, actor_email, entity, entity_id, action, summary)
    values (auth.uid(), nullif(auth.jwt() ->> 'email', ''), 'person', v_id, 'create',
            jsonb_build_object('name', v_name));
  end if;
  -- Aliases are also_known_as facts (CR-015); this function never writes persons.aliases.
  return v_id;
end;
$$;

-- ── upsert_relation_type ────────────────────────────────────────────────────

create or replace function public.upsert_relation_type(payload jsonb) returns text
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_code text := btrim(coalesce(payload ->> 'code', ''));
  v_old public.relation_types;
  v_new public.relation_types;
  v_summary jsonb := '{}'::jsonb;
begin
  if not public.is_editor() then
    raise exception 'editor role required' using errcode = '42501';
  end if;
  perform public.ensure_app_user();
  if v_code = '' then
    raise exception 'relation code is required' using errcode = '23514';
  end if;
  select * into v_old from public.relation_types where code = v_code;
  if found then
    update public.relation_types set
      label_zh = coalesce(nullif(payload ->> 'label_zh', ''), label_zh),
      label_en = coalesce(payload ->> 'label_en', label_en),
      implied_parent = coalesce((payload ->> 'implied_parent')::boolean, implied_parent),
      parent_end = coalesce(nullif(payload ->> 'parent_end', ''), parent_end),
      subject_kinds = coalesce(
        case when jsonb_typeof(payload -> 'subject_kinds') = 'array' then array(select jsonb_array_elements_text(payload -> 'subject_kinds')) end,
        subject_kinds),
      object_kinds = coalesce(
        case when jsonb_typeof(payload -> 'object_kinds') = 'array' then array(select jsonb_array_elements_text(payload -> 'object_kinds')) end,
        object_kinds),
      attrs_schema = coalesce(payload -> 'attrs_schema', attrs_schema),
      is_active = coalesce((payload ->> 'is_active')::boolean, is_active)
    where code = v_code;
    select * into v_new from public.relation_types where code = v_code;
    if v_old.label_zh is distinct from v_new.label_zh then
      v_summary := v_summary || jsonb_build_object('label_zh', jsonb_build_object('from', v_old.label_zh, 'to', v_new.label_zh));
    end if;
    if v_old.implied_parent is distinct from v_new.implied_parent then
      v_summary := v_summary || jsonb_build_object('implied_parent', jsonb_build_object('from', v_old.implied_parent, 'to', v_new.implied_parent));
    end if;
    if v_old.parent_end is distinct from v_new.parent_end then
      v_summary := v_summary || jsonb_build_object('parent_end', jsonb_build_object('from', v_old.parent_end, 'to', v_new.parent_end));
    end if;
    if v_old.is_active is distinct from v_new.is_active then
      v_summary := v_summary || jsonb_build_object('is_active', jsonb_build_object('from', v_old.is_active, 'to', v_new.is_active));
    end if;
    if v_old.subject_kinds is distinct from v_new.subject_kinds then
      v_summary := v_summary || jsonb_build_object('subject_kinds', jsonb_build_object('from', v_old.subject_kinds, 'to', v_new.subject_kinds));
    end if;
    if v_old.object_kinds is distinct from v_new.object_kinds then
      v_summary := v_summary || jsonb_build_object('object_kinds', jsonb_build_object('from', v_old.object_kinds, 'to', v_new.object_kinds));
    end if;
    if v_summary <> '{}'::jsonb then
      insert into public.audit_log (actor_id, actor_email, entity, entity_id, action, summary)
      values (auth.uid(), nullif(auth.jwt() ->> 'email', ''), 'relation_type', null, 'update',
              v_summary || jsonb_build_object('code', v_code));
    end if;
  else
    insert into public.relation_types (code, label_zh, label_en, implied_parent, parent_end,
      subject_kinds, object_kinds, attrs_schema, is_active)
    values (v_code,
      nullif(payload ->> 'label_zh', ''), coalesce(payload ->> 'label_en', ''),
      coalesce((payload ->> 'implied_parent')::boolean, false),
      coalesce(nullif(payload ->> 'parent_end', ''), 'subject'),
      coalesce(case when jsonb_typeof(payload -> 'subject_kinds') = 'array' then array(select jsonb_array_elements_text(payload -> 'subject_kinds')) end,
        '{}'::text[]),
      coalesce(case when jsonb_typeof(payload -> 'object_kinds') = 'array' then array(select jsonb_array_elements_text(payload -> 'object_kinds')) end,
        '{}'::text[]),
      coalesce(payload -> 'attrs_schema', '{}'::jsonb),
      coalesce((payload ->> 'is_active')::boolean, true));
    insert into public.audit_log (actor_id, actor_email, entity, entity_id, action, summary)
    values (auth.uid(), nullif(auth.jwt() ->> 'email', ''), 'relation_type', null, 'create',
            jsonb_build_object('code', v_code));
  end if;
  return v_code;
end;
$$;

-- ── upsert_source ───────────────────────────────────────────────────────────

create or replace function public.upsert_source(payload jsonb) returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_url text := public.normalize_url(nullif(payload ->> 'url', ''));
  v_id uuid;
  v_old public.sources;
begin
  if not public.is_editor() then
    raise exception 'editor role required' using errcode = '42501';
  end if;
  perform public.ensure_app_user();
  if v_url is null then
    raise exception 'source url is required' using errcode = '23514';
  end if;
  select * into v_old from public.sources where url = v_url order by created_at, id limit 1;
  if found then
    update public.sources set
      kind = coalesce(nullif(payload ->> 'kind', '')::public.source_kind, kind),
      title = coalesce(nullif(payload ->> 'title', ''), title),
      author = coalesce(nullif(payload ->> 'author', ''), author),
      page = coalesce(nullif(payload ->> 'page', ''), page),
      quote = coalesce(nullif(payload ->> 'quote', ''), quote),
      published_at = coalesce(nullif(payload ->> 'published_at', '')::date, published_at),
      accessed_at = coalesce(nullif(payload ->> 'accessed_at', '')::timestamptz, accessed_at)
    where id = v_old.id;
    insert into public.audit_log (actor_id, actor_email, entity, entity_id, action, summary)
    values (auth.uid(), nullif(auth.jwt() ->> 'email', ''), 'source', v_old.id, 'update',
            jsonb_build_object('url', v_url));
    return v_old.id;
  end if;
  insert into public.sources (kind, title, author, url, page, quote, published_at, accessed_at)
  values (
    coalesce(nullif(payload ->> 'kind', '')::public.source_kind, 'article'),
    coalesce(nullif(payload ->> 'title', ''), v_url, 'untitled'),
    nullif(payload ->> 'author', ''), v_url,
    nullif(payload ->> 'page', ''), nullif(payload ->> 'quote', ''),
    nullif(payload ->> 'published_at', '')::date,
    nullif(payload ->> 'accessed_at', '')::timestamptz
  ) returning id into v_id;
  insert into public.audit_log (actor_id, actor_email, entity, entity_id, action, summary)
  values (auth.uid(), nullif(auth.jwt() ->> 'email', ''), 'source', v_id, 'create',
          jsonb_build_object('url', v_url));
  return v_id;
end;
$$;

-- ── set_fact_status ─────────────────────────────────────────────────────────

create or replace function public.set_fact_status(p_fact uuid, p_status text, p_reason text default null)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_old public.facts;
  v_new public.fact_status;
begin
  if not public.is_editor() then
    raise exception 'editor role required' using errcode = '42501';
  end if;
  perform public.ensure_app_user();
  if nullif(p_status, '') is null then
    raise exception 'status is required' using errcode = '23514';
  end if;
  v_new := nullif(p_status, '')::public.fact_status;
  if v_new not in ('published', 'disputed') then
    raise exception 'only published ↔ disputed is allowed (got %)', p_status using errcode = '23514';
  end if;
  select * into v_old from public.facts where id = p_fact;
  if not found then
    raise exception 'unknown fact %', p_fact using errcode = '23503';
  end if;
  if v_old.status not in ('published', 'disputed') then
    raise exception 'fact % is % and cannot be % by this RPC', p_fact, v_old.status, v_new
      using errcode = '23514';
  end if;
  if v_old.status = v_new then
    return;
  end if;
  update public.facts set status = v_new, updated_at = now() where id = p_fact;
  -- The facts audit trigger records {status:{from,to}}; the reason is appended
  -- as its own row so the history shows why the curator changed it.
  if nullif(p_reason, '') is not null then
    insert into public.audit_log (actor_id, actor_email, entity, entity_id, action, summary)
    values (auth.uid(), nullif(auth.jwt() ->> 'email', ''), 'fact', p_fact, 'update',
            jsonb_build_object('reason', p_reason));
  end if;
end;
$$;

-- ── Grants ──────────────────────────────────────────────────────────────────

revoke all on function public.facts_audit() from public, anon, authenticated;
revoke all on function public.entry_sources(uuid, jsonb, boolean) from public, anon, authenticated;
revoke all on function public.upsert_org(jsonb) from public, anon;
revoke all on function public.upsert_person(jsonb) from public, anon;
revoke all on function public.upsert_relation_type(jsonb) from public, anon;
revoke all on function public.upsert_source(jsonb) from public, anon;
revoke all on function public.set_fact_status(uuid, text, text) from public, anon;

grant execute on function public.upsert_org(jsonb) to authenticated;
grant execute on function public.upsert_person(jsonb) to authenticated;
grant execute on function public.upsert_relation_type(jsonb) to authenticated;
grant execute on function public.upsert_source(jsonb) to authenticated;
grant execute on function public.set_fact_status(uuid, text, text) to authenticated;

comment on function public.upsert_org(jsonb) is
  'T-014a: create/revise an org and its sourced founded fact; editor only';
comment on function public.upsert_person(jsonb) is
  'T-014a: create/revise a person (aliases are also_known_as facts); editor only';
comment on function public.upsert_relation_type(jsonb) is
  'T-014a/FR-009: register or revise a predicate, including parent_end, without a deploy';
comment on function public.upsert_source(jsonb) is
  'T-014a/FR-006: create or revise a source by normalized URL; editor only';
comment on function public.set_fact_status(uuid, text, text) is
  'T-014a/FR-005: published ↔ disputed with an audit row; editor only';

commit;
