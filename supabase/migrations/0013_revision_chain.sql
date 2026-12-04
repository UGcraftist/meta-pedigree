-- 0013_revision_chain.sql — T-014b (S-10 edit half, FR-006/007/008/009/014)
--
--   * relation_edges exposes the registry's parent_end so the client no longer
--     hardcodes split_from/controlled_by/merged_into (the 0003 rule duplicated
--     in network/model.ts); orientation stays server-derived in tree_edges.
--   * upsert_org's founded fact becomes a revision chain: a changed date
--     supersedes the old published fact and inserts a revision_of row; a
--     no_source revise drops the old fact_sources. A changed date supersedes and
--     inserts a revision; only same-date metadata is updated in place.
--   * record_merge_decision records a curator's same-name decision (audit
--     action merge, summary {decision, candidates, source_id}) without merging
--     rows (FR-014; CR-016 item 6).
--   * upsert_stance_axis lets R1 add a stance axis without a deploy (FR-011).
-- All functions are create or replace (re-creatable in 0014); the relation_edges
-- redefinition re-issues anon/authenticated grants. Revision rows and the view
-- definition are data/DDL, not undone by reverting code. Owner pastes in the editor.

begin;

-- ── relation_edges: registry polarity exposed ──────────────────────────────

drop view if exists public.relation_edges;

create view public.relation_edges
  with (security_invoker = true) as
select
  f.id            as fact_id,
  f.subject_kind,
  f.subject_id,
  f.object_kind,
  f.object_id,
  f.predicate_code,
  rt.label_zh,
  rt.label_en,
  rt.implied_parent,
  rt.parent_end,
  f.start_date    as relation_date,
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
  and rt.is_active;

comment on view public.relation_edges is
  'Every published, public org→org relation with raw orientation and registry type/label/parent_end (T-012/CR-014, T-014b); base-table RLS applies (security_invoker).';

revoke all on public.relation_edges from public, anon, authenticated;
grant select on public.relation_edges to authenticated;

-- ── upsert_org: revision chain for the founded fact ────────────────────────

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
  v_new_fact uuid;
  v_fact_date date;
  v_fact_visibility public.visibility;
  v_fact_certainty public.certainty;
  v_fact_qualifier public.certainty;
  v_fact_attrs jsonb;
  v_fact_no_source boolean;
  v_eff_no_source boolean;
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

  -- FR-008 (T-014b): the founded fact is a revision chain. A changed date
  -- supersedes the old published fact and inserts a new one (revision_of),
  -- instead of mutating evidence in place (0006:186-189, security.md Repudiation).
  if payload ? 'founded_date' then
    if v_no_source and coalesce(jsonb_typeof(payload -> 'sources') = 'array'
         and exists (select 1 from jsonb_array_elements(payload -> 'sources') e
                     where nullif(e ->> 'url', '') is not null), false) then
      raise exception 'no_source=true cannot be combined with a URL source' using errcode = '23514';
    end if;
    if v_founded is null then
      update public.facts set status = 'superseded', updated_at = now()
      where subject_kind = 'org' and subject_id = v_id and predicate_code = 'founded'
        and status in ('published', 'disputed');
    else
      select id, start_date, visibility, certainty, qualifier, attrs, no_source
        into v_fact, v_fact_date, v_fact_visibility, v_fact_certainty, v_fact_qualifier, v_fact_attrs, v_fact_no_source
      from public.facts
      where subject_kind = 'org' and subject_id = v_id and predicate_code = 'founded'
        -- a disputed founding row is superseded too; preserving both would leave
        -- two active facts for one conflict_key after a date change (T-014b)
        and status in ('published', 'disputed')
      order by created_at desc, id desc limit 1;

      v_eff_no_source := case when payload ? 'no_source' then v_no_source else coalesce(v_fact_no_source, false) end;

      if v_fact is null then
        insert into public.facts (subject_kind, subject_id, predicate_code,
          start_date, start_precision, certainty, qualifier, visibility, no_source, status, created_by)
        values ('org', v_id, 'founded', v_founded, v_founded_prec, 'exact', 'exact',
          coalesce(v_visibility, 'public'), v_eff_no_source, 'published', auth.uid())
        returning id into v_fact;
        perform public.entry_sources(v_fact, payload -> 'sources', v_eff_no_source);
        if exists (select 1 from public.fact_sources where fact_id = v_fact) then
          update public.facts set no_source = false where id = v_fact;
        end if;
        insert into public.audit_log (actor_id, actor_email, entity, entity_id, action, summary)
        values (auth.uid(), nullif(auth.jwt() ->> 'email', ''), 'fact', v_fact, 'publish',
                jsonb_build_object('start_date', v_founded, 'no_source', v_eff_no_source));

      elsif v_fact_date is distinct from v_founded then
        -- A changed date needs a source or an explicit no_source; inheriting the
        -- old row's flag would allow a new unsourced date (CR-016 item 12).
        if not v_no_source then
          if coalesce(jsonb_typeof(payload -> 'sources') = 'array'
                      and exists (
                        select 1 from jsonb_array_elements(payload -> 'sources') e
                        where nullif(e ->> 'url', '') is not null
                      ), false) is not true then
            raise exception 'a changed founded date needs a source (or no_source=true)' using errcode = '23514';
          end if;
        end if;
        -- Supersede every active founded row (a conflict group can be
        -- published + disputed); otherwise a date change leaves two active rows.
        update public.facts set status = 'superseded', updated_at = now()
        where subject_kind = 'org' and subject_id = v_id and predicate_code = 'founded'
          and status in ('published', 'disputed');
        insert into public.facts (subject_kind, subject_id, predicate_code,
          start_date, start_precision, certainty, qualifier, visibility, no_source, attrs,
          status, revision_of, created_by)
        values ('org', v_id, 'founded', v_founded, v_founded_prec,
          coalesce(v_fact_certainty, 'exact'), coalesce(v_fact_qualifier, 'exact'),
          coalesce(v_visibility, v_fact_visibility, 'public'), v_eff_no_source,
          coalesce(v_fact_attrs, '{}'::jsonb), 'published', v_fact, auth.uid())
        returning id into v_new_fact;
        perform public.entry_sources(v_new_fact, payload -> 'sources', v_eff_no_source);
        if exists (select 1 from public.fact_sources where fact_id = v_new_fact) then
          update public.facts set no_source = false where id = v_new_fact;
          v_eff_no_source := false;
        end if;
        insert into public.audit_log (actor_id, actor_email, entity, entity_id, action, summary)
        values (auth.uid(), nullif(auth.jwt() ->> 'email', ''), 'fact', v_new_fact, 'publish',
                jsonb_build_object('start_date', v_founded, 'no_source', v_eff_no_source,
                                   'revision_of', v_fact));
        v_fact := v_new_fact;

      else
        update public.facts set
          start_precision = v_founded_prec, visibility = coalesce(v_visibility, visibility),
          no_source = v_eff_no_source
        where id = v_fact;
        if payload ? 'sources' and coalesce(jsonb_typeof(payload -> 'sources') = 'array'
             and exists (select 1 from jsonb_array_elements(payload -> 'sources') e
                         where nullif(e ->> 'url', '') is not null), false) then
          perform public.entry_sources(v_fact, payload -> 'sources', false);
          update public.facts set no_source = false where id = v_fact;
        elsif v_eff_no_source then
          delete from public.fact_sources where fact_id = v_fact;
        end if;
      end if;
    end if;
  end if;

  return v_id;
end;
$$;


-- ── record_merge_decision ───────────────────────────────────────────────────

create or replace function public.record_merge_decision(
  p_candidates uuid[], p_source_id uuid, p_decision text)
returns bigint
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_id bigint;
begin
  if not public.is_editor() then
    raise exception 'editor role required' using errcode = '42501';
  end if;
  perform public.ensure_app_user();
  if p_decision is null or p_decision not in ('keep_separate', 'merge_later') then
    raise exception 'decision must be keep_separate or merge_later' using errcode = '23514';
  end if;
  if p_candidates is null or cardinality(p_candidates) < 2
     or exists (select 1 from unnest(p_candidates) c where c is null) then
    raise exception 'at least two candidates are required' using errcode = '23514';
  end if;
  if exists (
    select 1 from unnest(p_candidates) c
    where not exists (select 1 from public.orgs o where o.id = c)
  ) then
    raise exception 'dangling candidate org' using errcode = '23503';
  end if;
  if p_source_id is null or not exists (select 1 from public.sources where id = p_source_id) then
    raise exception 'dangling source %', p_source_id using errcode = '23503';
  end if;
  insert into public.audit_log (actor_id, actor_email, entity, entity_id, action, summary)
  values (auth.uid(), nullif(auth.jwt() ->> 'email', ''), 'org', p_candidates[1], 'merge',
          jsonb_build_object('decision', p_decision,
                             'candidates', to_jsonb(p_candidates),
                             'source_id', p_source_id))
  returning id into v_id;
  return v_id;
end;
$$;

-- ── upsert_stance_axis ──────────────────────────────────────────────────────

create or replace function public.upsert_stance_axis(payload jsonb) returns text
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_code text := btrim(coalesce(payload ->> 'code', ''));
  v_min numeric := nullif(payload ->> 'scale_min', '')::numeric;
  v_max numeric := nullif(payload ->> 'scale_max', '')::numeric;
  v_old public.stance_axes;
  v_new public.stance_axes;
  v_summary jsonb := '{}'::jsonb;
begin
  if not public.is_editor() then
    raise exception 'editor role required' using errcode = '42501';
  end if;
  perform public.ensure_app_user();
  if v_code = '' or v_code !~ '^[a-z][a-z0-9_]*$' then
    raise exception 'axis code must match ^[a-z][a-z0-9_]*$' using errcode = '23514';
  end if;
  if nullif(payload ->> 'label_zh', '') is null then
    raise exception 'axis label_zh is required' using errcode = '23514';
  end if;
  select * into v_old from public.stance_axes where code = v_code;
  if found then
    update public.stance_axes set
      label_zh = coalesce(nullif(payload ->> 'label_zh', ''), label_zh),
      label_en = coalesce(nullif(payload ->> 'label_en', ''), label_en),
      scale_min = coalesce(v_min, scale_min),
      scale_max = coalesce(v_max, scale_max),
      anchors = coalesce(payload -> 'anchors', anchors)
    where code = v_code;
    select * into v_new from public.stance_axes where code = v_code;
    if v_old.label_zh is distinct from v_new.label_zh then
      v_summary := v_summary || jsonb_build_object('label_zh', jsonb_build_object('from', v_old.label_zh, 'to', v_new.label_zh));
    end if;
    if v_old.scale_min is distinct from v_new.scale_min or v_old.scale_max is distinct from v_new.scale_max then
      v_summary := v_summary || jsonb_build_object('scale', jsonb_build_object('from', v_old.scale_min || '..' || v_old.scale_max, 'to', v_new.scale_min || '..' || v_new.scale_max));
    end if;
    if v_summary <> '{}'::jsonb then
      insert into public.audit_log (actor_id, actor_email, entity, entity_id, action, summary)
      values (auth.uid(), nullif(auth.jwt() ->> 'email', ''), 'stance_axis', null, 'update',
              v_summary || jsonb_build_object('code', v_code));
    end if;
  else
    if v_min is null or v_max is null or v_min >= v_max then
      raise exception 'scale_min < scale_max is required' using errcode = '23514';
    end if;
    insert into public.stance_axes (code, label_zh, label_en, scale_min, scale_max, anchors)
    values (v_code, payload ->> 'label_zh', coalesce(payload ->> 'label_en', ''),
      v_min, v_max, coalesce(payload -> 'anchors', '{}'::jsonb));
    insert into public.audit_log (actor_id, actor_email, entity, entity_id, action, summary)
    values (auth.uid(), nullif(auth.jwt() ->> 'email', ''), 'stance_axis', null, 'create',
            jsonb_build_object('code', v_code));
  end if;
  return v_code;
end;
$$;

-- ── Grants ──────────────────────────────────────────────────────────────────

revoke all on function public.record_merge_decision(uuid[], uuid, text) from public, anon;
revoke all on function public.upsert_stance_axis(jsonb) from public, anon;
grant execute on function public.record_merge_decision(uuid[], uuid, text) to authenticated;
grant execute on function public.upsert_stance_axis(jsonb) to authenticated;

comment on function public.record_merge_decision(uuid[], uuid, text) is
  'T-014b/FR-014: record a same-name keep_separate/merge_later decision (no destructive merge)';
comment on function public.upsert_stance_axis(jsonb) is
  'T-014b/FR-011: create or revise a stance axis without a deploy';

commit;
