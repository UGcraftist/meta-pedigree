#!/usr/bin/env node
// T-023a: replay every committed migration from an empty PGlite database.
//
// This is a model of the platform, not the platform: it proves the files are
// complete and self-consistent, the grants/RLS/searches have the expected
// shape, and the committed schema report is reproducible.  It cannot prove
// Supabase's GoTrue/JWT, PostgREST status mapping, or the dev/prod catalogs.

import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '..', '..');
const MIGRATIONS = join(ROOT, 'supabase', 'migrations');
const REPORT = join(ROOT, 'supabase', 'schema-report.txt');
const PLATFORM = join(HERE, '00_platform.sql');
const REPORT_SQL = join(HERE, 'schema_report.sql');
const require = createRequire(join(ROOT, 'web', 'package.json'));
const { PGlite } = await import(require.resolve('@electric-sql/pglite'));
const { pg_trgm } = await import(require.resolve('@electric-sql/pglite/contrib/pg_trgm'));

const args = new Set(process.argv.slice(2));
const write = args.has('--write');
const migrationDir = process.argv.includes('--migrations')
  ? resolve(process.argv[process.argv.indexOf('--migrations') + 1])
  : MIGRATIONS;

function fail(message) {
  console.error(`sql-check: ${message}`);
  process.exit(1);
}

function versionFromPackage() {
  const pkg = JSON.parse(readFileSync(join(ROOT, 'web', 'package.json'), 'utf8'));
  return pkg.devDependencies['@electric-sql/pglite'];
}

function migrationFiles() {
  return readdirSync(migrationDir)
    .filter((name) => /^\d{4}_[a-z0-9_]+\.sql$/.test(name))
    .sort((a, b) => Number(a.slice(0, 4)) - Number(b.slice(0, 4)));
}

function readMigration(name) {
  const raw = readFileSync(join(migrationDir, name));
  if (raw[0] === 0xef && raw[1] === 0xbb && raw[2] === 0xbf) fail(`${name} has a BOM`);
  if (raw.includes(0x0d)) fail(`${name} contains CR/LF`);
  return raw.toString('utf8');
}

function hasOwnTransaction(sql) {
  return /^\s*begin\s*;/im.test(sql) && /^\s*commit\s*;/im.test(sql);
}

function errorCode(error) {
  if (error?.code) return String(error.code);
  const match = String(error?.message ?? '').match(/\b[0-9A-Z]{5}\b/);
  return match ? match[0] : '';
}

async function expectError(db, label, sql, code, { rollback = false } = {}) {
  try {
    await db.exec(sql);
  } catch (error) {
    if (errorCode(error) === code) {
      if (rollback) {
        try {
          await db.exec('rollback');
        } catch {
          // The server may already have ended the transaction block.
        }
      }
      return;
    }
    fail(`${label}: expected ${code}, got ${errorCode(error) || error.message}`);
  }
  fail(`${label}: expected ${code}, but the statement succeeded`);
}

async function assertAcl(db) {
  const rows = await db.query(`
    select c.relname, c.relkind,
      has_table_privilege('authenticated', c.oid, 'SELECT') as a_select,
      has_table_privilege('authenticated', c.oid, 'INSERT') as a_insert,
      has_table_privilege('authenticated', c.oid, 'UPDATE') as a_update,
      has_table_privilege('authenticated', c.oid, 'DELETE') as a_delete,
      has_table_privilege('authenticated', c.oid, 'TRUNCATE') as a_truncate,
      has_table_privilege('authenticated', c.oid, 'REFERENCES') as a_references,
      has_table_privilege('authenticated', c.oid, 'TRIGGER') as a_trigger,
      has_table_privilege('anon', c.oid, 'SELECT') as n_select,
      has_table_privilege('anon', c.oid, 'INSERT') as n_insert,
      has_table_privilege('anon', c.oid, 'UPDATE') as n_update,
      has_table_privilege('anon', c.oid, 'DELETE') as n_delete,
      has_table_privilege('anon', c.oid, 'TRUNCATE') as n_truncate,
      has_table_privilege('anon', c.oid, 'REFERENCES') as n_references,
      has_table_privilege('anon', c.oid, 'TRIGGER') as n_trigger
    from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind in ('r','p','v','m')
    order by c.relname`);
  for (const row of rows.rows) {
    if (!row.a_select) fail(`${row.relname}: authenticated lacks SELECT`);
    for (const name of ['a_insert', 'a_update', 'a_delete', 'a_truncate', 'a_references', 'a_trigger']) {
      if (row[name]) fail(`${row.relname}: authenticated has ${name.slice(2).toUpperCase()}`);
    }
    for (const name of ['n_select', 'n_insert', 'n_update', 'n_delete', 'n_truncate', 'n_references', 'n_trigger']) {
      if (row[name]) fail(`${row.relname}: anon has ${name.slice(2).toUpperCase()}`);
    }
  }
}

async function assertions(db) {
  await expectError(
    db,
    'enum value cannot be used in the transaction that adds it',
    "begin; alter type public.org_kind add value 'mp_probe'; create table public.__mp_enum_probe (k public.org_kind default 'mp_probe'); rollback;",
    '55P04',
    { rollback: true },
  );

  await expectError(db, 're-run of an existing object is 42P07', 'create table public.orgs (id int);', '42P07');

  await expectError(
    db,
    'anon cannot select a view (42501, not a 401 guess)',
    'set role anon; select count(*) from public.tree_nodes;',
    '42501',
  );
  await db.exec('reset role');

  await db.exec('set role authenticated');
  try {
    await db.query('select count(*) from public.tree_nodes');
  } catch (error) {
    fail(`authenticated read of tree_nodes failed: ${errorCode(error) || error.message}`);
  } finally {
    await db.exec('reset role');
  }

  await expectError(
    db,
    'authenticated has SELECT, not INSERT, on base tables',
    "set role authenticated; insert into public.orgs (name) values ('mp probe');",
    '42501',
  );
  await db.exec('reset role');

  await assertAcl(db);

  const noPinned = await db.query(`select p.proname
       from pg_proc p
       join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public' and p.prosecdef
        and not exists (
          select 1 from unnest(coalesce(p.proconfig, '{}'::text[])) c
           where c like 'search_path=%'
        )`);
  if (noPinned.rows.length !== 0) fail(`security definer without pinned search_path: ${noPinned.rows.map((r) => r.proname).join(', ')}`);

  const noInvoker = await db.query(`select c.relname
       from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relkind = 'v'
        and not coalesce(array_to_string(c.reloptions, ','), '') like '%security_invoker=true%'`);
  if (noInvoker.rows.length !== 0) fail(`view without security_invoker: ${noInvoker.rows.map((r) => r.relname).join(', ')}`);

  await db.exec(`
    create function public.__mp_acl_probe() returns int language sql as 'select 1';
    revoke all on function public.__mp_acl_probe() from public, anon, authenticated;
    grant execute on function public.__mp_acl_probe() to authenticated;
    create or replace function public.__mp_acl_probe() returns int language sql as 'select 2';
  `);
  const acl = await db.query(
    "select has_function_privilege('authenticated', 'public.__mp_acl_probe()', 'EXECUTE') as auth, has_function_privilege('anon', 'public.__mp_acl_probe()', 'EXECUTE') as anon",
  );
  if (!acl.rows[0].auth || acl.rows[0].anon) {
    fail('create or replace function did not preserve the explicit ACL');
  }
  await db.exec('drop function public.__mp_acl_probe();');

  await db.exec('create table public.__mp_default_acl (id int);');
  const aclDefault = await db.query(
    "select has_table_privilege('anon', 'public.__mp_default_acl', 'INSERT') as anon",
  );
  if (!aclDefault.rows[0].anon) fail('platform default privileges were not issued for the replay role');
  await db.exec('drop table public.__mp_default_acl;');

  const trigram = await db.query("select extversion from pg_extension where extname = 'pg_trgm'");
  if (trigram.rows.length !== 1) fail('pg_trgm is not installed');
  const similar = await db.query("select extensions.similarity('abc', 'abc') as s");
  if (Number(similar.rows[0].s) !== 1) fail('pg_trgm similarity() is not working');

  await db.query("select * from public.search_entities('zzzz')");
}

async function main() {
  const files = migrationFiles();
  if (files.length === 0) fail('no migration files found');
  const db = new PGlite({ extensions: { pg_trgm } });
  await db.waitReady;
  await db.exec(readFileSync(PLATFORM, 'utf8'));

  for (const name of files) {
    const sql = readMigration(name);
    try {
      if (hasOwnTransaction(sql)) {
        await db.exec(sql);
      } else {
        await db.exec('begin');
        try {
          await db.exec(sql);
          await db.exec('commit');
        } catch (error) {
          await db.exec('rollback');
          throw error;
        }
      }
    } catch (error) {
      fail(`${name}: ${error.message}`);
    }
    process.stdout.write(`ok ${name}\n`);
  }

  await assertions(db);

  const version = await db.query('select version()');
  const pgVersion = String(version.rows[0].version).match(/PostgreSQL\s+([0-9.]+)/)?.[1] ?? 'unknown';
  const trigram = await db.query("select extversion from pg_extension where extname = 'pg_trgm'");
  const report = await db.query(readFileSync(REPORT_SQL, 'utf8'));
  const hashes = files.map((name) => {
    const raw = readFileSync(join(migrationDir, name));
    return `# ${name} sha256=${createHash('sha256').update(raw).digest('hex')}`;
  });
  const body = report.rows[0].report;
  const text = [
    '# meta-pedigree schema report',
    `# pglite=${versionFromPackage()} postgres=${pgVersion} pg_trgm=${trigram.rows[0].extversion}`,
    '# source=empty-database replay of supabase/migrations',
    '# scope=public tables/views/columns/constraints/indexes/functions/policies/triggers/enums + pg_trgm',
    ...hashes,
    body,
    '',
  ].join('\n');

  console.log(`sql-check: ${files.length} migrations replayed, assertions ok`);
  console.log('sql-check: skipped credential-bound real-server rollback probe and live schema-drift (run make schema-drift)');

  if (write) {
    writeFileSync(REPORT, text);
    console.log(`wrote ${REPORT}`);
    return;
  }
  let committed;
  try {
    committed = readFileSync(REPORT, 'utf8');
  } catch {
    fail('schema-report.txt is missing; run make schema-report');
  }
  if (committed !== text) {
    const tmp = join(ROOT, 'supabase', '.schema-report.tmp');
    writeFileSync(tmp, text);
    try {
      execFileSync('diff', ['-u', REPORT, tmp], { stdio: 'inherit' });
    } catch {
      // diff's non-zero exit is the expected signal; the output is above.
    } finally {
      // Keep the file for inspection? Remove it: the report is the artifact.
      const { unlinkSync } = await import('node:fs');
      unlinkSync(tmp);
    }
    fail('schema-report.txt differs; run make schema-report');
  }
  await db.close();
}

await main();
