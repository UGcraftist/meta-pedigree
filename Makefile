PY := .venv/bin/python
WEB := web

.PHONY: setup venv test seed seed-dry probe views-probe write-probe security-probe headers-dist-check deploy-preview deploy-prod web-dev lint typecheck web-test check web-deps migrate prod-probe backup-prod sql-check schema-report schema-drift

setup: venv
	@test -f $(WEB)/package-lock.json || { echo "web/package-lock.json missing"; exit 1; }
	npm --prefix $(WEB) ci --no-audit --no-fund
	@node --version

venv:
	@test -x $(PY) || python3 -m venv .venv
	@.venv/bin/python -m pip --version >/dev/null 2>&1 || \
	  (python3 -c "import urllib.request; urllib.request.urlretrieve('https://bootstrap.pypa.io/get-pip.py','/tmp/mp-get-pip.py')" && .venv/bin/python /tmp/mp-get-pip.py)
	$(PY) -m pip install -r seed/requirements.txt

test:
	$(PY) -m pytest seed/tests -q

# Validate the bundle without touching a database.
seed-dry:
	$(PY) -m seed.importer --data seed/data --dry-run

# Import seed data through PostgREST: needs SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY (root .env).
seed:
	$(PY) -m seed.importer --data seed/data

# Prove RLS through the REST API: anon is refused, service_role may write.
probe:
	node seed/rls_probe.mjs

# Check the 0002 read-model views return the tree (run after pasting the migration).
views-probe:
	node seed/views_probe.mjs

# Prove the 0006 write RPCs: anon+readonly denied, editor writes, audit + source merge.
# Needs SUPABASE_EDITOR_EMAIL/PASSWORD and SUPABASE_READONLY_EMAIL/PASSWORD in .env.
write-probe:
	node seed/write_probe.mjs

# Prove the T-018 auth boundary: a request with no apikey/token gets 401, and an
# invalid Bearer does not fall back to data. Needs SUPABASE_URL + SUPABASE_ANON_KEY;
# the service role adds the Auth-inventory check.
security-probe:
	PROBE_ENV="$(or $(ENV),dev)" node seed/security_probe.mjs

# CI runs this after `npm --prefix web run build`: the built copy must be byte-identical
# to the selected committed template. ENV is mandatory so a dev/prod mix-up fails.
headers-dist-check: web-deps
	@test -n "$(ENV)" || { echo "ENV=dev|prod is required"; exit 2; }
	cmp web/headers/_headers.$(ENV) web/dist/_headers

# T-019a: build the dev-backed artifact, assert it is not prod, deploy to the
# Pages preview branch, and verify the deployed headers. Never the production branch.
deploy-preview: web-deps
	./web/scripts/deploy-preview.sh

# T-019b: build the prod-backed artifact, assert prod-only headers, deploy
# branch master, and verify the six deployed headers. One-way; owner-approved.
deploy-prod: web-deps
	./web/scripts/deploy-prod.sh

# T-023a/T-023b: apply one committed migration byte-for-byte (DR-0010).
# dev uses SUPABASE_DB_URL; prod uses SUPABASE_PROD_DB_URL, from a local .env only.
migrate: venv
	$(PY) supabase/migrate.py --file "$(FILE)" --env "$(ENV)" --confirm-prod "$(CONFIRM_PROD)"

# T-023b: proof of the fresh prod replay (receipts, schema, ACLs, anon; one rolled-back fixture).
prod-probe: venv
	$(PY) supabase/prod_probe.py

# T-019b/CR-023: manual Free-plan prod backup (dockerized pg_dump 17).
backup-prod:
	./supabase/backup_prod.sh

# T-023a: replay 0001... from an empty PGlite DB and diff the committed report.
# Credential-free, so `make check` runs it.
sql-check: web-deps
	node supabase/sqlcheck/replay.mjs

# Regenerate the committed report after a deliberate schema change.
schema-report: web-deps
	node supabase/sqlcheck/replay.mjs --write

# T-023a/T-023b: live catalog vs the report (dev also measures rollback semantics).
# Needs SUPABASE_DB_URL or SUPABASE_PROD_DB_URL in local .env; outside `check`.
# ENV defaults to dev; use ENV=prod for the T-023b pre/post comparison.
schema-drift: venv
	$(PY) supabase/schema_drift.py --env "$(or $(ENV),dev)"

# Fail loudly instead of silently skipping the web checks when setup was never run.
web-deps:
	@test -d $(WEB)/node_modules || { echo "web/node_modules missing — run 'make setup'"; exit 1; }

lint: web-deps
	npm --prefix $(WEB) run lint

# --force: ignore a stale *.tsbuildinfo (T-009's stale-import incident);
# `npm run build` stays incremental.
typecheck: web-deps
	npm --prefix $(WEB) run typecheck -- --force

web-test: web-deps
	npm --prefix $(WEB) run test

# Credential-free quality gate. Clean checkout: `make setup && make check`.
# TH probes (seed/views/write-probe) stay out: they need service_role and accounts.
check:
	@echo "--- structure"
	python3 .dsh/skills/project-flow/scripts/structure.py check
	$(MAKE) -s test
	$(MAKE) -s lint
	$(MAKE) -s typecheck
	$(MAKE) -s web-test
	$(MAKE) -s sql-check
	@echo "check ok: structure + pytest + eslint + tsc + vitest + sql-check"

# Vite dev server for S-01 (needs web/.env.local; login: dev editor account).
web-dev:
	cd web && npm run dev
