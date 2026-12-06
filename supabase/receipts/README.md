# Migration receipts

`<env>.jsonl` is append-only and written only by `supabase/migrate.py`
(DR-0010). One JSON object per attempted apply.

Fields: `version`, `name`, `hash` (= `sha256_file`), `git_blob_sha`,
`git_commit`, `sha256_file`, `sha256_applied`, `wrapped`, `env`, `project_ref`,
`pooler`, `applied_at`, `actor`, `route`, `status`, `failed_after`,
`rolled_back`, `tree_dirty`, `dirty_outside_supabase`, `drift`.

- `sha256_applied` is the hash of the exact bytes sent; it is null when no
  bytes were sent (connection failure or `BEGIN` failure). `status=ok`
  requires it to equal `sha256_file`.
- `failed_after` is the server's error object, not a statement ordinal.
- `rolled_back` is `true`, `false` or `null` (unknown, e.g. connection lost).
- `prod.jsonl` starts with the T-023b replay: `0001…0015` in numeric order,
  each applied once with `make migrate ENV=prod CONFIRM_PROD=<prod-ref>`.
  Its presence does not mean prod has data; T-023b leaves the tables empty.
- Pre-DR-0010 dev history (including `0014`'s `unproven` row) stays in
  `docs/design/data-model.md`; it is never hand-written here.
