# SQL / migration lessons (for advisor review)

Purpose: one place to review the recurring SQL defects behind the migration work. Evidence remains in
`docs/project/changes.md`, `docs/design/data-model.md` and `.advisor/log.md`; this is a summary, not a
second source of truth.

## Incidents

1. **`0012` — cached SQL editor copy was pasted repeatedly.** The committed file was fine; the bytes that
   reached the server were not. Re-pasting looked like the fix and made the divergence worse.
   Lesson: **transport is part of correctness.** A file gate cannot prove what the server ran.
2. **`0014` — `begin/commit` stripped on the `SUPABASE_DB_URL` route.** The applied text differed from the
   file, so `sha256_file != sha256_applied` and no environment has a clean receipt. The file was never
   applied as committed anywhere.
   Lesson: **the migration file owns its transaction boundaries; never edit, reformat or split bytes.**
   The receipt must carry both hashes and an `unproven` status where they differ.
3. **PGlite replay of `0012` found six blockers although `CREATE` succeeded.** Enum/text `COALESCE`,
   audit enum written as `text`, `tree_nodes` lost its min-depth dedupe, founded fact written as `draft`,
   `NOT NULL label_en` with a null client value, and the relation form/path absent.
   Lesson: **DDL success is not execution success.** Replay must call every RPC with realistic payloads,
   assert the resulting rows/views, and include a canary that turns red when a migration is broken.
4. **Grants were inferred from a 401.** `drop/create` views re-acquired Supabase default privileges (anon
   and authenticated ALL), while anon's 401 came from the base tables, not the view ACL.
   Lesson: **explicit `grant/revoke` for every recreated object; never infer ACLs from a response code.**
   `sql-check` must reproduce `alter default privileges` in its platform baseline and probe `anon` and
   `authenticated` roles at SQL level; `views-probe` remains the PostgREST/JWT evidence.
5. **Mixed transaction ownership.** Nine migrations open `begin;…commit;`; five have none. An apply script
   that opens its own transaction would make byte-editing the normal step, which is how `0014` happened.
   Lesson: **connect with `autocommit=True`, send the file verbatim, and record `wrapped` rather than
   silently wrapping.** The DR must say "the file is the transaction authority".
6. **PGlite's honest limit.** It is PostgreSQL 17 wasm replaying a PostgreSQL 16 target; it cannot prove
   Supabase default privileges, GoTrue/JWT, PostgREST 401 vs 42501, extension placement or prod.
   Lesson: **label it a model, fail (never skip) when it cannot run, load real `pg_trgm`, and keep one
   real-platform replay before prod (T-023b).**
7. **`make check` never saw SQL.** That is why the `0012` defects survived a green build and a review that
   did not replay.
   Lesson: **put secret-free `sql-check` inside `make check`; keep `schema-drift` local and credential-bound.**

## Rules to carry into T-023a/b

- Apply exact committed bytes; bind the receipt to `git_blob_sha` + `sha256_file` + `sha256_applied`.
- Refuse dirty tree, CRLF/BOM, CI environment, and `ENV=prod` before T-023b; assert project ref per env.
- Never edit a migration to make a route work. If the route needs edited bytes, the route is wrong.
- Every recreated view/function gets explicit `revoke`/`grant`; every role claim gets a SQL-level probe.
- Replay from an empty database is the only proof of file completeness; a database that already has the
  schema proves nothing about the next environment.
- A test or probe is evidence only when it has been shown to fail (canary / negative control).

## Status

- This is the first consolidated SQL-lessons summary; earlier versions existed only as entries in
  `.advisor/log.md`, `changes.md` and `data-model.md`.
- T-023a is **not implemented yet**; no SQL was applied while writing this.
- Advisor review requested before T-023a implementation (esp. rules 1, 3, 5, 6).
