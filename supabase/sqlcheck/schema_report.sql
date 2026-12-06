-- Deterministic public-schema report used by both PGlite and live drift.
--
-- Scope is deliberate: only the objects the migrations own live in `public`;
-- Supabase's auth/storage/realtime schemas are platform, not this project's
-- schema.  Version-specific privileges (`MAINTAIN`, PG 17+) and the
-- `extensions.` qualification PG 16 adds to operator classes are normalised
-- so a PG 16 model and a PG 17 dev database compare on meaning, not spelling.
-- Default privileges are asserted by replay.mjs instead of reported here:
-- they belong to the platform role, not to the migration files.

with
rels as (
  select c.oid, c.relname, c.relkind, c.relrowsecurity,
         c.relforcerowsecurity, c.reloptions, c.relacl, c.relowner
  from pg_class c
  join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind in ('r', 'p', 'v', 'm', 'S')
),
rel_acl as (
  select r.relname,
         case when a.grantee = 0 then 'PUBLIC' else pg_get_userbyid(a.grantee) end as grantee,
         a.privilege_type, a.is_grantable
  from rels r
  cross join lateral aclexplode(coalesce(r.relacl, acldefault(
    (case when r.relkind = 'S' then 's' else 'r' end)::"char", r.relowner))) a
  where a.privilege_type <> 'MAINTAIN'
    and (a.grantee = 0 or pg_get_userbyid(a.grantee) in ('anon','authenticated','service_role','postgres'))
),
fn_acl as (
  select p.oid,
         case when a.grantee = 0 then 'PUBLIC' else pg_get_userbyid(a.grantee) end as grantee,
         a.privilege_type, a.is_grantable
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
  cross join lateral aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
  where n.nspname = 'public'
    and a.privilege_type <> 'MAINTAIN'
    and (a.grantee = 0 or pg_get_userbyid(a.grantee) in ('anon','authenticated','service_role','postgres'))
)
select jsonb_pretty(jsonb_build_object(
  'tables', (
    select coalesce(jsonb_agg(jsonb_build_object(
      'name', r.relname,
      'rls', r.relrowsecurity,
      'force_rls', r.relforcerowsecurity,
      'acl', (
        select coalesce(jsonb_agg(jsonb_build_object(
          'grantee', grantee, 'privilege', privilege_type, 'grantable', is_grantable
        ) order by grantee, privilege_type, is_grantable), '[]'::jsonb)
        from rel_acl where relname = r.relname
      )
    ) order by r.relname), '[]'::jsonb)
    from rels r where r.relkind in ('r','p')
  ),
  'columns', (
    select coalesce(jsonb_agg(jsonb_build_object(
      'table', r.relname,
      'position', a.attnum,
      'name', a.attname,
      'type', format_type(a.atttypid, a.atttypmod),
      'not_null', a.attnotnull,
      'default', pg_get_expr(d.adbin, d.adrelid)
    ) order by r.relname, a.attnum), '[]'::jsonb)
    from rels r
    join pg_attribute a on a.attrelid = r.oid and a.attnum > 0 and not a.attisdropped
    left join pg_attrdef d on d.adrelid = r.oid and d.adnum = a.attnum
    where r.relkind in ('r','p','v','m')
  ),
  'constraints', (
    select coalesce(jsonb_agg(jsonb_build_object(
      'table', r.relname, 'name', c.conname, 'type', c.contype,
      'definition', replace(regexp_replace(pg_get_constraintdef(c.oid, true), '\s+', ' ', 'g'), 'extensions.', '')
    ) order by r.relname, c.conname), '[]'::jsonb)
    from pg_constraint c join rels r on r.oid = c.conrelid
  ),
  'indexes', (
    select coalesce(jsonb_agg(jsonb_build_object(
      'table', r.relname, 'name', i.relname,
      'unique', x.indisunique, 'primary', x.indisprimary,
      'definition', replace(regexp_replace(pg_get_indexdef(x.indexrelid, 0, true), '\s+', ' ', 'g'), 'extensions.', '')
    ) order by r.relname, i.relname), '[]'::jsonb)
    from pg_index x
    join rels r on r.oid = x.indrelid
    join pg_class i on i.oid = x.indexrelid
  ),
  'views', (
    select coalesce(jsonb_agg(jsonb_build_object(
      'name', r.relname,
      'definition', replace(regexp_replace(pg_get_viewdef(r.oid, true), '\s+', ' ', 'g'), 'extensions.', ''),
      'options', coalesce(to_jsonb(r.reloptions), '[]'::jsonb),
      'acl', (
        select coalesce(jsonb_agg(jsonb_build_object(
          'grantee', grantee, 'privilege', privilege_type, 'grantable', is_grantable
        ) order by grantee, privilege_type, is_grantable), '[]'::jsonb)
        from rel_acl where relname = r.relname
      )
    ) order by r.relname), '[]'::jsonb)
    from rels r where r.relkind = 'v'
  ),
  'functions', (
    select coalesce(jsonb_agg(jsonb_build_object(
      'name', p.proname,
      'args', pg_get_function_identity_arguments(p.oid),
      'result', pg_get_function_result(p.oid),
      'security_definer', p.prosecdef,
      'volatility', p.provolatile,
      'config', coalesce(to_jsonb(p.proconfig), '[]'::jsonb),
      'acl', (
        select coalesce(jsonb_agg(jsonb_build_object(
          'grantee', grantee, 'privilege', privilege_type, 'grantable', is_grantable
        ) order by grantee, privilege_type, is_grantable), '[]'::jsonb)
        from fn_acl where oid = p.oid
      )
    ) order by p.proname, pg_get_function_identity_arguments(p.oid)), '[]'::jsonb)
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
  ),
  'policies', (
    select coalesce(jsonb_agg(jsonb_build_object(
      'table', tablename, 'name', policyname,
      'roles', (select jsonb_agg(x order by x) from unnest(roles) x),
      'command', cmd, 'using', qual, 'check', with_check
    ) order by tablename, policyname), '[]'::jsonb)
    from pg_policies where schemaname = 'public'
  ),
  'triggers', (
    select coalesce(jsonb_agg(jsonb_build_object(
      'table', r.relname, 'name', t.tgname,
      'definition', replace(regexp_replace(pg_get_triggerdef(t.oid, true), '\s+', ' ', 'g'), 'extensions.', '')
    ) order by r.relname, t.tgname), '[]'::jsonb)
    from pg_trigger t join rels r on r.oid = t.tgrelid
    where not t.tgisinternal
  ),
  'enums', (
    select coalesce(jsonb_agg(jsonb_build_object(
      'name', t.typname, 'label', e.enumlabel, 'sort', e.enumsortorder
    ) order by t.typname, e.enumsortorder), '[]'::jsonb)
    from pg_type t
    join pg_enum e on e.enumtypid = t.oid
    join pg_namespace n on n.oid = t.typnamespace
    where n.nspname = 'public'
  ),
  'extensions', (
    select coalesce(jsonb_agg(jsonb_build_object(
      'name', e.extname, 'version', e.extversion, 'schema', n.nspname
    ) order by e.extname), '[]'::jsonb)
    from pg_extension e
    join pg_namespace n on n.oid = e.extnamespace
    where e.extname = 'pg_trgm'
  ),
  'role_settings', (
    select coalesce(jsonb_agg(jsonb_build_object(
      'role', r.rolname, 'settings', to_jsonb(s.setconfig)
    ) order by r.rolname), '[]'::jsonb)
    from pg_db_role_setting s
    join pg_roles r on r.oid = s.setrole
    where s.setdatabase = 0 and r.rolname in ('anon','authenticated','service_role')
  )
)) as report;
