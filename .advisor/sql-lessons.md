# SQL / migration lessons (for advisor review)

Purpose: one place to review the recurring SQL defects behind the migration work. Evidence remains in
`docs/project/changes.md`, `docs/design/data-model.md` and `.advisor/log.md`; this is a summary, not a
second source of truth. Where the primary record marks a claim `unproven` or unreproducible, this file
carries that marker instead of compressing it away.

## Incidents

1. **`0012` — cached SQL editor copy was pasted once; later re-pastes carried new file versions.**
   This is a **mixed** incident, not pure transport: the editor once served a cached copy, and the
   subsequent re-pastes also included real corrections (the presence-based revise / blind-edit fix).
   The committed file was not always the bytes that reached the server.
   Lesson: **transport is part of correctness.** A file gate cannot prove what the server ran.
2. **`0014` — `begin/commit` stripped on the `SUPABASE_DB_URL` route.** This is the pure transport
   incident. The file was never applied as committed anywhere; `sha256_applied` is **unknown**, which is
   why the ledger row is `unproven` rather than "different".
   Lesson: **the migration file owns its transaction boundaries; never edit, reformat or split bytes.**
   The receipt schema needs a nullable `sha256_applied` and an `unproven` status.
3. **`0012`'s defects were caught by review rounds and probes, not by `CREATE` succeeding.** The
   documented source is T-014a's three review rounds plus `write-probe`/`views-probe`
   (`changes.md:451`; `log.md:163-164`; `STATE.md:41`): enum/text `COALESCE`, audit enum written as
   `text`, `tree_nodes` losing its min-depth dedupe, founded fact written as `draft`, and the relation
   form/path absent. A historical PGlite claim exists (`changes.md:478`) but is **unreproducible until a
   committed harness exists** (`log.md:229`, `:292`); this summary does not claim that run happened.
   Lesson: **DDL success is not execution success.** Replay must call every RPC with realistic payloads,
   assert the resulting rows/views, and include a canary that turns red when a migration is broken.
4. **Grants were inferred from a 401, and three mechanisms were collapsed into one.** The repo has
   proven: (i) Supabase's `alter default privileges … grant all on tables` catches new tables **and
   views**; (ii) PostgreSQL grants `EXECUTE` on a new function to `PUBLIC`, so a function migration must
   `revoke public, anon` before granting; (iii) `create or replace function` preserves the ACL and must
   never become `drop`+`create`. Anon's 401 came from the base tables, not the view ACL.
   Lesson: **name the mechanism, then write explicit `grant/revoke` for every recreated object; never
   infer ACLs from a response code.** `00_platform.sql` must issue the default privileges for the same
   granting role that then runs the replay, or the gate misses its own class.
5. **Mixed transaction ownership.** Of 13 migrations, **nine** have `begin;…commit;` (`0005`, `0006`,
   `0008`–`0014`) and **four** have none (`0001`–`0004`; the `begin` tokens at
   `0001_init.sql:40,60,252,285` are plpgsql bodies). Those four are the entire blast radius of the
   wrapping rule. A wrap implemented by concatenating `begin;`/`commit;` into the executed string would
   make the hashes differ by construction and legitimate the byte edit that produced `0014`.
   Lesson: **connect with `autocommit=True`; open a wrapped transaction with a separate statement on
   the same connection; send the file's bytes as one parameter-less `execute()`; `sha256_applied` covers
   only those bytes; record `wrapped: true` with the two hashes equal.** Under autocommit a mid-file
   failure in an unwrapped file leaves committed DDL; record `failed_after`, do not auto-retry, and let
   T-023b replay `0001`–`0004` first.
6. **PGlite's honest limit is a choice, not a given.** PGlite 0.2.x is PostgreSQL 16; 0.3.x moved to
   PostgreSQL 17. Nothing is pinned yet. It cannot prove Supabase default privileges, GoTrue/JWT,
   PostgREST 401 vs 42501, extension placement or prod.
   Lesson: **pin the exact PGlite version, print it in `schema-report.txt`'s header, use the PG 16 line
   if it carries real `pg_trgm`, otherwise record why PG 17 was chosen; fail (never skip) when the
   extension cannot load, and keep one real-platform replay before prod (T-023b).**
7. **`make check` never saw SQL, and no committed gate could catch the `0012` defects.** The defects
   **were** caught, late and by hand, through three review rounds plus probes (`STATE.md:41`).
   Lesson: **put secret-free `sql-check` inside `make check`; keep `schema-drift` local and
   credential-bound.**
8. **Migration numbers were taken as "next free" three times.** `0003_write_rpc` collided with
   `0003`/`0004`, `0005` collided, and `0008` collided with the reserved `0007_search` — the third
   occurrence of the same class (`log.md:8`, `:13`, `:46`).
   Lesson: **allocate numbers only in the ledger; other documents cite a migration by name, and reserved
   gaps (`0007`) stay gaps.**

## Rules to carry into T-023a/b

- Apply exact committed bytes; bind the receipt to `git_blob_sha` + `sha256_file` + `sha256_applied`.
  `git_blob_sha` is recomputed from HEAD and is the outside-the-script evidence; the two hashes are
  equal by construction on the script route and are evidence only on the editor fallback and for
  historical rows. Add a can-fail test that hands the applier an edited buffer and asserts refusal.
- Refuse dirty tree, untracked files, CRLF/BOM, CI environment, and `ENV=prod` before T-023b; assert
  project ref per env.
- Never edit a migration to make a route work. If the route needs edited bytes, the route is wrong.
- A wrapped apply opens the transaction with a separate statement and leaves the file bytes untouched;
  `wrapped: true` with equal hashes is the only honest receipt. Record `failed_after` on partial apply.
- Every recreated view/function gets explicit `revoke`/`grant`; distinguish default privileges, the
  `PUBLIC` function grant, and ACL preservation across `create or replace`; probe roles at SQL level.
- Replay from an empty database is the only proof of file completeness; a database that already has the
  schema proves nothing about the next environment.
- `schema-drift` must name its non-clean outcome: a diff becomes a numbered repair migration, never a
  note. Expect a first-run diff (`0011` renumbered, `0013`/`0012` out of order, `0014` stripped).
- A test or probe is evidence only when it has been shown to fail (canary / negative control).
- Pin `psycopg[binary]` in `seed/requirements.txt` and PGlite in `web/devDependencies`; prove a fresh
  checkout passes `make setup && make check`.
- Receipts are script-written and append-only. Pre-DR-0010 history, including `0014`'s `unproven` row,
  stays in `data-model.md`'s ledger; `dev.jsonl` starts at the first script apply.
- Allocate migration numbers only in the ledger; a reserved gap is not "next free".

## Status

- This is the consolidated SQL-lessons summary; earlier versions existed only as entries in
  `.advisor/log.md`, `changes.md` and `data-model.md`.
- T-023a is **not implemented yet**; no SQL was applied while writing this.
- Advisor review of the first version returned **change** (D1–D12); this revision applies all twelve.
  The open T-023a acceptance-criteria gaps (wrap mechanism, dirty drift outcome, dependency pinning,
  PG version, receipt schema, ACL preservation) are folded into `docs/project/plan.md`.
