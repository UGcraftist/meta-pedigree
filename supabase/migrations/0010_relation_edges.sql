-- 0010_relation_edges.sql
-- T-012 (CR-014 route A): the S-04 network needs every published org→org
-- relation, not only the pedigree edges. `tree_edges` (0003) filters to
-- rt.implied_parent and drops the raw orientation, so renamed_from /
-- allied_with / related_to never reached the client (CR-014 context).
--   * raw subject/object preserved (orientation is derived in the client with
--     the same rule as 0003: split_from/controlled_by/merged_into are
--     object→subject; the rest subject→object);
--   * registry type + labels exposed for a registry-driven legend (FR-009:
--     a new type must render without a code change);
--   * implied_parent flagged so the chain walk uses lineage edges only and a
--     related_to edge can never drag a stranger into a lineage (FR-012).
-- Grants: a new view in `public` re-triggers Supabase default privileges
-- (anon ALL, authenticated ALL); the block below re-issues the rule the other
-- views carry. `role_table_grants` must be re-run after applying.
begin;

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
  'Every published, public org→org relation with its raw orientation and registry type/label (T-012/CR-014). Unlike tree_edges it keeps non-lineage types; base-table RLS applies (security_invoker).';

revoke all on public.relation_edges from anon;
revoke insert, update, delete, truncate, references, trigger
  on public.relation_edges from authenticated;
grant select on public.relation_edges to authenticated;

commit;
