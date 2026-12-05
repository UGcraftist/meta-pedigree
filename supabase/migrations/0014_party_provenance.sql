-- 0014_party_provenance.sql — T-017a / CR-017 / DR-0008
--
-- Party-domain provenance and the licence field the R1 requirements already
-- promised:
--   * org_kind gains `party` (enum value only; never used in this transaction).
--   * sources.licence (NFR-008 / BUG-004) + backfill of pre-T-017 rows.
--   * stance_sources: the missing source link for every stance (FR-001/FR-002),
--     with RLS and grants re-issued in this file.
--   * a deferred constraint that a published stance has at least one source,
--     plus the symmetric delete guard.
--   * upsert_stance keeps its (jsonb) signature and accepts sources[] in the
--     same transaction; upsert_source accepts licence.
--   * the retired left_right axis is deleted only when no stance uses it;
--     the economic axis itself is data (seed vocabulary), not DDL.
--
-- One-way door: owner pastes this in the dev SQL editor; prod gets it through
-- T-023's fresh-DB replay. Do not use the new enum value in this transaction.

begin;

-- ── org_kind: party ─────────────────────────────────────────────────────────
alter type public.org_kind add value if not exists 'party';

-- ── sources.licence (NFR-008 / BUG-004) ────────────────────────────────────
alter table public.sources
  add column if not exists licence text;

update public.sources
set licence = 'unknown'
where licence is null;

comment on column public.sources.licence is
  'Per-source licence / terms label (NFR-008); unknown is an explicit backfill value for pre-T-017 rows.';

-- ── stance_sources (FR-001/FR-002 provenance for every stance) ─────────────
create table if not exists public.stance_sources (
  stance_id uuid not null references public.stances (id) on delete cascade,
  source_id uuid not null references public.sources (id),
  locator   text,
  primary key (stance_id, source_id)
);

alter table public.stance_sources enable row level security;

drop policy if exists stance_sources_editor_read on public.stance_sources;
create policy stance_sources_editor_read on public.stance_sources
  for select to authenticated using (public.is_editor());

-- Supabase default privileges grant new tables to anon/authenticated; re-issue
-- the same tightening the view migrations use. Writes go through the importer
-- (service_role) or upsert_stance, never table-level browser writes.
revoke all on table public.stance_sources from public, anon;
revoke all on table public.stance_sources from authenticated;
grant select on table public.stance_sources to authenticated;

comment on table public.stance_sources is
  'Source link per stance (FR-001/FR-002); editor-read only, written by upsert_stance or the seed importer.';

-- ── published stance must have a source ────────────────────────────────────
create or replace function public.stance_has_source(p_stance uuid) returns boolean
language sql
stable
set search_path = pg_catalog, public, pg_temp
as $$
  select exists (select 1 from public.stance_sources where stance_id = p_stance);
$$;

create or replace function public.require_stance_source() returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
begin
  if new.status = 'published' and not public.stance_has_source(new.id) then
    raise exception 'published stance % needs at least one source', new.id using errcode = '23514';
  end if;
  return new;
end;
$$;

drop trigger if exists stances_require_source on public.stances;
create constraint trigger stances_require_source
  after insert or update on public.stances
  deferrable initially deferred
  for each row execute function public.require_stance_source();

create or replace function public.guard_stance_source_delete() returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
begin
  if exists (select 1 from public.stances where id = old.stance_id and status = 'published')
     and not exists (select 1 from public.stance_sources where stance_id = old.stance_id) then
    raise exception 'published stance % cannot lose its last source', old.stance_id using errcode = '23514';
  end if;
  return old;
end;
$$;

drop trigger if exists stance_sources_keep_one on public.stance_sources;
create constraint trigger stance_sources_keep_one
  after delete on public.stance_sources
  deferrable initially deferred
  for each row execute function public.guard_stance_source_delete();

-- ── retire left_right (only when unused) ───────────────────────────────────
delete from public.stance_axes ax
where ax.code = 'left_right'
  and not exists (select 1 from public.stances s where s.axis_code = ax.code);

-- ── upsert_source: licence in the same (jsonb) signature ───────────────────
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
      licence = coalesce(nullif(payload ->> 'licence', ''), licence),
      published_at = coalesce(nullif(payload ->> 'published_at', '')::date, published_at),
      accessed_at = coalesce(nullif(payload ->> 'accessed_at', '')::timestamptz, accessed_at)
    where id = v_old.id;
    insert into public.audit_log (actor_id, actor_email, entity, entity_id, action, summary)
    values (auth.uid(), nullif(auth.jwt() ->> 'email', ''), 'source', v_old.id, 'update',
            jsonb_build_object('url', v_url));
    return v_old.id;
  end if;
  insert into public.sources (
    kind, title, author, url, page, quote, licence, published_at, accessed_at
  ) values (
    coalesce(nullif(payload ->> 'kind', '')::public.source_kind, 'article'),
    coalesce(nullif(payload ->> 'title', ''), v_url, 'untitled'),
    nullif(payload ->> 'author', ''), v_url,
    nullif(payload ->> 'page', ''), nullif(payload ->> 'quote', ''),
    coalesce(nullif(payload ->> 'licence', ''), 'unknown'),
    nullif(payload ->> 'published_at', '')::date,
    nullif(payload ->> 'accessed_at', '')::timestamptz
  ) returning id into v_id;
  insert into public.audit_log (actor_id, actor_email, entity, entity_id, action, summary)
  values (auth.uid(), nullif(auth.jwt() ->> 'email', ''), 'source', v_id, 'create',
          jsonb_build_object('url', v_url));
  return v_id;
end;
$$;

-- ── upsert_stance: same (jsonb) signature, sources[] in one transaction ────
create or replace function public.upsert_stance(payload jsonb) returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_stance_id uuid := nullif(payload ->> 'id', '')::uuid;
  v_party uuid := nullif(payload ->> 'party_org_id', '')::uuid;
  v_axis text := payload ->> 'axis_code';
  v_existing public.stances;
  v_status public.fact_status := coalesce(
    nullif(payload ->> 'status', '')::public.fact_status, 'draft');
  v_visibility public.visibility := coalesce(
    nullif(payload ->> 'visibility', '')::public.visibility,
    case when coalesce(nullif(payload ->> 'status', ''), 'draft') = 'draft' then 'hidden'::public.visibility
         else 'public'::public.visibility end);
  v_src jsonb;
  v_url text;
  v_sid uuid;
begin
  if not public.is_editor() then
    raise exception 'editor role required' using errcode = '42501';
  end if;
  perform public.ensure_app_user();

  if v_status not in ('draft', 'published') then
    raise exception 'R1 allows stance status draft or published (got %)', v_status using errcode = '23514';
  end if;
  if not exists (select 1 from public.orgs where id = v_party) then
    raise exception 'dangling party org %', v_party using errcode = '23503';
  end if;
  if not exists (select 1 from public.stance_axes where code = v_axis) then
    raise exception 'unknown stance axis %', v_axis using errcode = '23503';
  end if;

  if v_stance_id is not null then
    select * into v_existing from public.stances where id = v_stance_id;
    if not found then
      raise exception 'dangling stance %', v_stance_id using errcode = '23503';
    end if;
    if v_existing.status not in ('draft', 'in_review') then
      raise exception 'stance % is % and cannot be edited in place',
        v_stance_id, v_existing.status using errcode = '23514';
    end if;
    update public.stances set
      party_org_id = v_party,
      axis_code = v_axis,
      value = (payload ->> 'value')::numeric,
      target_org_id = nullif(payload ->> 'target_org_id', '')::uuid,
      start_date = nullif(payload ->> 'start_date', '')::date,
      start_precision = coalesce(
        nullif(payload ->> 'start_precision', '')::public.date_precision, 'unknown'),
      end_date = nullif(payload ->> 'end_date', '')::date,
      end_precision = coalesce(
        nullif(payload ->> 'end_precision', '')::public.date_precision, 'unknown'),
      notes = nullif(payload ->> 'notes', ''),
      status = v_status,
      visibility = v_visibility
    where id = v_stance_id;
  else
    insert into public.stances (
      party_org_id, axis_code, value, target_org_id,
      start_date, start_precision, end_date, end_precision, notes,
      status, visibility
    ) values (
      v_party, v_axis, (payload ->> 'value')::numeric,
      nullif(payload ->> 'target_org_id', '')::uuid,
      nullif(payload ->> 'start_date', '')::date,
      coalesce(nullif(payload ->> 'start_precision', '')::public.date_precision, 'unknown'),
      nullif(payload ->> 'end_date', '')::date,
      coalesce(nullif(payload ->> 'end_precision', '')::public.date_precision, 'unknown'),
      nullif(payload ->> 'notes', ''),
      v_status, v_visibility
    ) returning id into v_stance_id;
  end if;

  if payload ? 'sources' and jsonb_typeof(payload -> 'sources') = 'array' then
    for v_src in select * from jsonb_array_elements(payload -> 'sources') loop
      v_url := public.normalize_url(nullif(v_src ->> 'url', ''));
      v_sid := null;
      if v_url is not null then
        select id into v_sid from public.sources
        where url = v_url
        order by created_at, id
        limit 1;
      end if;
      if v_sid is null then
        insert into public.sources (
          kind, title, author, url, page, quote, licence, published_at, accessed_at
        ) values (
          coalesce(nullif(v_src ->> 'kind', '')::public.source_kind, 'article'),
          coalesce(nullif(v_src ->> 'title', ''), v_url, 'untitled'),
          nullif(v_src ->> 'author', ''),
          v_url,
          nullif(v_src ->> 'page', ''),
          nullif(v_src ->> 'quote', ''),
          coalesce(nullif(v_src ->> 'licence', ''), 'unknown'),
          nullif(v_src ->> 'published_at', '')::date,
          nullif(v_src ->> 'accessed_at', '')::timestamptz
        ) returning id into v_sid;
      end if;
      insert into public.stance_sources (stance_id, source_id, locator)
      values (v_stance_id, v_sid, nullif(v_src ->> 'locator', ''))
      on conflict (stance_id, source_id) do nothing;
    end loop;
  end if;

  if v_status = 'published' and not public.stance_has_source(v_stance_id) then
    raise exception 'published stance % needs at least one source', v_stance_id using errcode = '23514';
  end if;
  return v_stance_id;
end;
$$;

revoke all on function public.upsert_stance(jsonb) from public, anon;
grant execute on function public.upsert_stance(jsonb) to authenticated;
revoke all on function public.upsert_source(jsonb) from public, anon;
grant execute on function public.upsert_source(jsonb) to authenticated;
revoke all on function public.stance_has_source(uuid) from public, anon;
grant execute on function public.stance_has_source(uuid) to authenticated;

comment on function public.upsert_stance(jsonb) is
  'T-017a/CR-017: stance upsert in the original (jsonb) signature; sources[] written in the same transaction; a published stance needs a source.';
comment on function public.upsert_source(jsonb) is
  'T-017a/CR-017: source upsert with licence (NFR-008).';

commit;
