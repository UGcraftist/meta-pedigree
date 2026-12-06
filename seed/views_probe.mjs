#!/usr/bin/env node
// Sanity check for the 0002 read-model views (T-004). Run after pasting
// 0002_read_model.sql into the dev SQL editor: `make views-probe`.
// Uses service_role (bypasses RLS) to prove the view SQL itself works —
// RLS is enforced by security_invoker and covered by `make probe`.
import { readFileSync } from "node:fs";

const env = {};
try {
  for (const line of readFileSync(new URL("../.env", import.meta.url), "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m) env[m[1]] = m[2].replace(/^"|"$/g, "");
  }
} catch {
  console.error("no .env at repo root");
  process.exit(1);
}
const url = (env.SUPABASE_URL ?? "").replace(/\/$/, "");
const key = env.SUPABASE_SERVICE_ROLE_KEY ?? "";
const anon = env.SUPABASE_ANON_KEY ?? "";
if (!url || !key) {
  console.error("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required");
  process.exit(1);
}

async function get(path) {
  const res = await fetch(`${url}/rest/v1/${path}`, {
    headers: { apikey: key, authorization: `Bearer ${key}` },
  });
  if (!res.ok) throw new Error(`${path}: HTTP ${res.status} ${await res.text()}`);
  return res.json();
}

const nodes = await get("tree_nodes?select=*&order=depth.asc,name.asc&limit=200");
const edges = await get("tree_edges?select=*&limit=200");
const detail = await get("org_detail?select=*&limit=50");
const people = await get("person_detail?select=*&limit=200");
const relations = await get("relation_edges?select=*&limit=2000");

// DR-0007:48 — the retired OpenAPI documented these payloads; the contract now
// lives in api.md, so the live response shape is asserted here and in write-probe.
// assertShape requires the named keys and their types but allows extra columns
// (additive changes are fine); depth/is_root are nullable because 0004's left
// join can emit null for an org unreachable from any root.
function fail(msg) {
  console.error(`FAIL: ${msg}`);
  process.exit(1);
}
function checkValue(path, value, type) {
  const ok =
    type === "string|null"
      ? value === null || typeof value === "string"
      : type === "number|null"
        ? value === null || typeof value === "number"
        : type === "boolean|null"
          ? value === null || typeof value === "boolean"
          : type === "object|null"
            ? value === null || (typeof value === "object" && !Array.isArray(value))
            : type === "array|null"
              ? value === null || Array.isArray(value)
              : typeof value === type;
  if (!ok) fail(`${path}: expected ${type}, got ${value === null ? "null" : typeof value} (${JSON.stringify(value)})`);
}
function assertShape(name, row, shape) {
  if (row === null || typeof row !== "object") fail(`${name}: not an object`);
  for (const key of Object.keys(shape)) {
    if (!(key in row)) fail(`${name}: missing key ${key}`);
    checkValue(`${name}.${key}`, row[key], shape[key]);
  }
}
const NODE_SHAPE = { id: "string", name: "string", kind: "string", country_code: "string|null", founded_date: "string|null", founded_precision: "string", depth: "number|null", is_root: "boolean|null", child_count: "number", parent_count: "number" };
const EDGE_SHAPE = { fact_id: "string", parent_org_id: "string", child_org_id: "string", predicate_code: "string", relation_date: "string|null", start_precision: "string", end_date: "string|null", end_precision: "string", qualifier: "string", amount: "number|null" };
const DETAIL_SHAPE = { id: "string", name: "string", kind: "string", country_code: "string|null", founded_date: "string|null", founded_precision: "string", notes: "string|null" };
const FACT_SHAPE = { id: "string", predicate: "string", label_zh: "string|null", label_en: "string|null", status: "string", conflict_key: "string", subject_kind: "string|null", subject_id: "string|null", subject_name: "string|null", object_kind: "string|null", object_id: "string|null", object_name: "string|null", start_date: "string|null", start_precision: "string", end_date: "string|null", end_precision: "string|null", qualifier: "string|null", amount: "number|null", attrs: "object|null", certainty: "string|null", no_source: "boolean" };
const RELATION_EDGE_SHAPE = { fact_id: "string", subject_kind: "string", subject_id: "string", object_kind: "string", object_id: "string", predicate_code: "string", label_zh: "string|null", label_en: "string|null", implied_parent: "boolean", parent_end: "string", relation_date: "string|null", start_precision: "string", end_date: "string|null", end_precision: "string|null", qualifier: "string|null", amount: "number|null" };
const PERSON_DETAIL_SHAPE = { id: "string", name: "string", aliases: "array|null", country_code: "string|null", birth_date: "string|null", birth_precision: "string", death_date: "string|null", death_precision: "string", notes: "string|null" };
const SOURCE_SHAPE = { title: "string", url: "string|null", kind: "string|null", quote: "string|null", locator: "string|null", author: "string|null", page: "string|null", published_at: "string|null", accessed_at: "string|null" };
for (const n of nodes) assertShape(`tree_nodes[${n.name}]`, n, NODE_SHAPE);
for (const e of edges) assertShape(`tree_edges[${e.fact_id}]`, e, EDGE_SHAPE);
for (const r of relations) {
  assertShape(`relation_edges[${r.fact_id}]`, r, RELATION_EDGE_SHAPE);
  if (r.parent_end !== "subject" && r.parent_end !== "object") fail(`relation_edges[${r.fact_id}].parent_end: ${r.parent_end}`);
}
for (const o of detail) {
  assertShape(`org_detail[${o.name}]`, o, DETAIL_SHAPE);
  if (!Array.isArray(o.facts)) fail(`org_detail[${o.name}].facts: not an array`);
  for (const f of o.facts) {
    assertShape(`org_detail[${o.name}].facts[${f.id}]`, f, FACT_SHAPE);
    if (!Array.isArray(f.sources)) fail(`org_detail[${o.name}].facts[${f.id}].sources: not an array`);
    f.sources.forEach((s, i) => assertShape(`org_detail[${o.name}].facts[${f.id}].sources[${i}]`, s, SOURCE_SHAPE));
  }
}
for (const p of people) {
  assertShape(`person_detail[${p.name}]`, p, PERSON_DETAIL_SHAPE);
  if (!Array.isArray(p.facts)) fail(`person_detail[${p.name}].facts: not an array`);
  for (const f of p.facts) {
    assertShape(`person_detail[${p.name}].facts[${f.id}]`, f, FACT_SHAPE);
    if (!Array.isArray(f.sources)) fail(`person_detail[${p.name}].facts[${f.id}].sources: not an array`);
    f.sources.forEach((s, i) => assertShape(`person_detail[${p.name}].facts[${f.id}].sources[${i}]`, s, SOURCE_SHAPE));
  }
}
console.log("response shapes: contract keys/types ok");

console.log(`tree_nodes:    ${nodes.length} rows (roots: ${nodes.filter((n) => n.is_root).length})`);
if (nodes.length !== 100) fail(`tree_nodes must have the T-017b 100-org fixture, found ${nodes.length}`);
for (const n of nodes) console.log(`  ${"  ".repeat(n.depth)}${n.name} [d${n.depth}]`);
console.log(`tree_edges:    ${edges.length} rows`);
console.log(`relation_edges: ${relations.length} rows`);
if (relations.length < edges.length) fail(`relation_edges (${relations.length}) has fewer rows than tree_edges (${edges.length}); 0010 must widen, not narrow`);
if (!relations.some((r) => !r.implied_parent)) fail("relation_edges has no non-lineage row (allied_with/related_to missing); 0010 regressed to the tree_edges filter");
const relPreds = new Set(relations.map((r) => r.predicate_code));
for (const pred of ["allied_with", "related_to"]) {
  if (!relPreds.has(pred)) fail(`relation_edges lacks the T-017b non-pedigree fixture ${pred}`);
}
if (new Set(relations.map((r) => r.fact_id)).size !== relations.length) fail("relation_edges has duplicate fact_id rows");
for (const e of edges) console.log(`  ${e.predicate_code} ${e.relation_date ?? "?"} → child ${e.child_org_id}`);
console.log(`org_detail:    ${detail.length} rows`);
console.log(`person_detail: ${people.length} rows`);
if (people.length !== 3) fail(`person_detail must have the T-017b 3-person fixture, found ${people.length}`);

const withFacts = detail.filter((o) => o.facts?.length > 0).length;
console.log(`  orgs with facts: ${withFacts}/${detail.length}`);
const sourced = detail.flatMap((o) => o.facts ?? []).filter((f) => f.sources?.some((s) => s.url));
console.log(`  facts with a URL source: ${sourced.length}`);
const missing = Number(detail.find((o) => o.name === "Boston Dynamics")?.facts?.length ?? 0) === 0;
// T-006 (0005): both ends of a fact are resolved in the view, not by the client.
// Seed fact: "Boston Dynamics · controlled_by · Hyundai Motor Group" — Boston
// Dynamics is the SUBJECT, so its drawer is the object-side case that round 2
// blocked on. Assert the resolved ends on BD's own row.
const bd = detail.find((o) => o.name === "Boston Dynamics");
const controlled = (bd?.facts ?? []).find(
  (f) =>
    f.predicate === "controlled_by" &&
    f.subject_name === "Boston Dynamics" &&
    f.object_name === "Hyundai Motor Group",
);
if (!controlled) {
  console.error("FAIL: org_detail lacks Boston Dynamics controlled_by Hyundai Motor Group (0005 not applied?)");
  process.exit(1);
}
if (!controlled.subject_id || !controlled.object_id) {
  console.error(`FAIL: both ends must be visible here (subject_id=${controlled.subject_id}, object_id=${controlled.object_id})`);
  process.exit(1);
}
// A fact with no object end must not fabricate one (founded has object_kind null).
const founded = (bd?.facts ?? []).find((f) => f.predicate === "founded");
if (!founded) {
  console.error("FAIL: org_detail lacks a founded fact for Boston Dynamics");
  process.exit(1);
}
if (founded.object_kind !== null || founded.object_id !== null) {
  console.error(`FAIL: founded fact must have no object end (object_kind=${founded.object_kind}, object_id=${founded.object_id})`);
  process.exit(1);
}
// T-010 (CR-010): a disputed pair and its group must be visible, and the
// provenance fields must actually be populated — a shape check that only sees
// nulls would pass on an empty fixture (log.md:27 "assertion that cannot fail").
const bdFacts = bd?.facts ?? [];
const EXPECTED_CONFLICT_ROWS = 3;
const disputed = bdFacts.filter((f) => f.predicate === "founded" && f.status === "disputed");
if (disputed.length < 2) {
  console.error(`FAIL: expected at least two disputed founded facts for Boston Dynamics, found ${disputed.length}`);
  process.exit(1);
}
const conflictGroup = bdFacts.filter((f) => f.predicate === "founded" && f.conflict_key === disputed[0].conflict_key);
if (conflictGroup.length !== EXPECTED_CONFLICT_ROWS) {
  console.error(`FAIL: conflict group for Boston Dynamics founded must have ${EXPECTED_CONFLICT_ROWS} rows, found ${conflictGroup.length}`);
  process.exit(1);
}
if (!conflictGroup.some((f) => f.status === "published") || disputed.some((d) => !conflictGroup.includes(d))) {
  console.error("FAIL: conflict group must contain the published row and both disputed rows");
  process.exit(1);
}
if (!conflictGroup.some((f) => f.status === "disputed" && f.no_source === true)) {
  console.error("FAIL: conflict group lacks the 争议 + 无来源 row (FR-001/FR-004 combined state)");
  process.exit(1);
}
// Pin the intended 1992–2004 org→org fixture: a person role that happens to
// end in a year (T-024 adds one to Boston Dynamics' payload) must not satisfy it.
const ranged = bdFacts.find(
  (f) =>
    f.subject_kind === "org" &&
    f.object_kind === "org" &&
    f.start_date === "1992-01-01" &&
    f.end_date === "2004-01-01" &&
    f.end_precision === "year",
);
if (!ranged) {
  console.error("FAIL: fixture lacks the 1992–2004 year-precision org→org range fact (end_date/end_precision unexercised)");
  process.exit(1);
}
const noSource = bdFacts.concat(detail.flatMap((o) => o.facts ?? [])).filter((f) => f.no_source === true);
if (noSource.length === 0) {
  console.error("FAIL: fixture lacks a no_source fact (FR-001 label unverifiable)");
  process.exit(1);
}
// T-024 (0009): the person fixture must carry at least two dated roles and a
// non-empty attrs.role, otherwise the role timeline has nothing to order and
// the `attrs` column would be shape-checked but never populated.
const raibert = people.find((p) => p.name === "Marc Raibert");
if (!raibert) {
  console.error("FAIL: person_detail lacks the Marc Raibert fixture (0009/seed not applied?)");
  process.exit(1);
}
const roleFacts = (raibert.facts ?? []).filter(
  (f) => f.predicate === "worked_at" && f.start_date !== null && f.subject_kind === "person" && f.object_kind === "org",
);
if (roleFacts.length < 2) {
  console.error(`FAIL: expected >=2 dated worked_at facts for Marc Raibert, found ${roleFacts.length}`);
  process.exit(1);
}
if (!roleFacts.some((f) => f.attrs && typeof f.attrs.role === "string" && f.attrs.role.length > 0)) {
  console.error("FAIL: no person role fact has a non-empty attrs.role (FR-009 title unreachable)");
  process.exit(1);
}
const roleOrgNames = new Set(roleFacts.map((f) => f.object_name));
if (!roleOrgNames.has("MIT") || !roleOrgNames.has("Boston Dynamics")) {
  console.error(`FAIL: Raibert roles do not resolve both org ends (${[...roleOrgNames].join(", ")})`);
  process.exit(1);
}
// T-017b: the expanded person fixture must be present and the Gill gap must
// remain reproducible from the dates (the UI labels it as library coverage).
const gill = people.find((p) => p.name === "Gill Pratt");
if (!gill) fail("person_detail lacks the Gill Pratt fixture");
const gillRoles = (gill.facts ?? []).filter((f) => f.predicate === "worked_at" && f.start_date !== null);
const gillYears = gillRoles.map((f) => Number(f.start_date.slice(0, 4))).sort((a, b) => a - b);
if (gillYears.length < 2 || gillYears[0] !== 1990 || !gillYears.includes(2015)) {
  fail(`Gill Pratt gap fixture changed (starts: ${gillYears.join(", ")})`);
}
if (!people.some((p) => p.name === "Daniela Rus")) fail("person_detail lacks the Daniela Rus fixture");
console.log(`  person roles: ${raibert.name} ${roleFacts.length} dated worked_at facts (${[...roleOrgNames].join(" → ")})`);
const multiSource = bdFacts.find((f) => (f.sources ?? []).length >= 2);
if (!multiSource) {
  console.error("FAIL: no fact has two sources (per-source citation button unexercised)");
  process.exit(1);
}
const populatedSources = detail
  .flatMap((o) => o.facts ?? [])
  .flatMap((f) => f.sources ?? [])
  .filter((s) => s.author && s.locator && s.accessed_at);
if (populatedSources.length === 0) {
  console.error("FAIL: no source has author + locator + accessed_at (FR-001 as-of unverifiable)");
  process.exit(1);
}
console.log(`  conflict group: ${conflictGroup.length} rows for one conflict_key (incl. 无来源); range fact: ${ranged.predicate} ${ranged.start_date}–${ranged.end_date}; multi-source fact: ${multiSource.predicate} (${(multiSource.sources ?? []).length}); provenance populated on ${populatedSources.length} source(s)`);

// security.md:33 — an anon caller must not read org_detail at all.
if (!anon) {
  if (!process.argv.includes("--allow-anon-skip")) {
    console.error("FAIL: SUPABASE_ANON_KEY is not set; anon denial is unchecked (pass --allow-anon-skip to skip)");
    process.exit(1);
  }
  console.log("  anon org_detail access: SKIPPED (--allow-anon-skip)");
} else {
  for (const view of ["org_detail", "person_detail", "tree_edges", "tree_nodes", "relation_edges"]) {
    let anonStatus = 0;
    try {
      const res = await fetch(`${url}/rest/v1/${view}?limit=1`, {
        headers: { apikey: anon, authorization: `Bearer ${anon}` },
      });
      anonStatus = res.status;
    } catch {
      anonStatus = -1;
    }
    if (anonStatus !== 401 && anonStatus !== 403) {
      console.error(`FAIL: anon read ${view} returned ${anonStatus}, expected 401/403 (grant regression)`);
      process.exit(1);
    }
    console.log(`  anon ${view} access: ${anonStatus} (denied, as required)`);
  }
  // facts_for is exposed as an RPC; anon must be refused by the missing execute grant.
  let rpcStatus = 0;
  try {
    const res = await fetch(`${url}/rest/v1/rpc/facts_for`, {
      method: "POST",
      headers: { apikey: anon, authorization: `Bearer ${anon}`, "content-type": "application/json" },
      body: JSON.stringify({ p_object_id: "00000000-0000-0000-0000-000000000000" }),
    });
    rpcStatus = res.status;
  } catch {
    rpcStatus = -1;
  }
  if (rpcStatus !== 401 && rpcStatus !== 403) {
    console.error(`FAIL: anon rpc/facts_for returned ${rpcStatus}, expected 401/403 (execute grant regression)`);
    process.exit(1);
  }
  console.log(`  anon rpc/facts_for access: ${rpcStatus} (denied, as required)`);

  // T-013b (0011): search_entities must be refused for anon as well.
  let searchStatus = 0;
  try {
    const res = await fetch(`${url}/rest/v1/rpc/search_entities`, {
      method: "POST",
      headers: { apikey: anon, authorization: `Bearer ${anon}`, "content-type": "application/json" },
      body: JSON.stringify({ p_q: "Boston" }),
    });
    searchStatus = res.status;
  } catch {
    searchStatus = -1;
  }
  if (searchStatus !== 401 && searchStatus !== 403) {
    console.error(`FAIL: anon rpc/search_entities returned ${searchStatus}, expected 401/403 (execute grant regression)`);
    process.exit(1);
  }
  console.log(`  anon rpc/search_entities access: ${searchStatus} (denied, as required)`);
}
// The app reads the views as `authenticated`, not as service_role. That path
// is the standing drift detector until CLI `db diff` lands (CR-006 Phase 2).
const editorEmail = env.SUPABASE_EDITOR_EMAIL;
const editorPassword = env.SUPABASE_EDITOR_PASSWORD;
if (!editorEmail || !editorPassword) {
  if (!process.argv.includes("--allow-auth-skip")) {
    console.error("FAIL: SUPABASE_EDITOR_EMAIL/PASSWORD missing; the app-role 200 control is unchecked (pass --allow-auth-skip to skip)");
    process.exit(1);
  }
  console.log("  authenticated views: SKIPPED (--allow-auth-skip)");
} else {
  const tokenRes = await fetch(`${url}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: { apikey: anon, "Content-Type": "application/json" },
    body: JSON.stringify({ email: editorEmail, password: editorPassword }),
  });
  if (!tokenRes.ok) {
    console.error(`FAIL: editor sign-in failed (${tokenRes.status}); set the editor password in .env`);
    process.exit(1);
  }
  const { access_token: token } = await tokenRes.json();
  for (const view of ["tree_nodes", "tree_edges", "org_detail", "person_detail", "relation_edges"]) {
    const res = await fetch(`${url}/rest/v1/${view}?limit=1`, {
      headers: { apikey: anon, authorization: `Bearer ${token}` },
    });
    if (!res.ok) {
      console.error(`FAIL: authenticated read ${view} returned ${res.status} (${await res.text()})`);
      process.exit(1);
    }
    console.log(`  authenticated ${view} access: 200`);
  }

  // 0011: a known seed name must come back, so the assertion can fail.
  const searchRes = await fetch(`${url}/rest/v1/rpc/search_entities`, {
    method: "POST",
    headers: { apikey: anon, authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: JSON.stringify({ p_q: "Boston" }),
  });
  if (!searchRes.ok) {
    console.error(`FAIL: authenticated rpc/search_entities returned ${searchRes.status} (${await searchRes.text()})`);
    process.exit(1);
  }
  const searchHits = await searchRes.json();
  if (!Array.isArray(searchHits) || !searchHits.some((hit) => hit.name === "Boston Dynamics")) {
    console.error("FAIL: rpc/search_entities did not return Boston Dynamics for 'Boston'");
    process.exit(1);
  }
  console.log(`  authenticated rpc/search_entities access: 200 (${searchHits.length} hit(s), Boston Dynamics found)`);

  // 0011/CR-015: the alias half must be exercised too (a name-only search
  // returning the org is not enough to prove also_known_as is wired).
  const aliasRes = await fetch(`${url}/rest/v1/rpc/search_entities`, {
    method: "POST",
    headers: { apikey: anon, authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: JSON.stringify({ p_q: "M.I.T." }),
  });
  if (!aliasRes.ok) {
    console.error(`FAIL: alias rpc/search_entities returned ${aliasRes.status} (${await aliasRes.text()})`);
    process.exit(1);
  }
  const aliasHits = await aliasRes.json();
  if (!Array.isArray(aliasHits) || !aliasHits.some((hit) => hit.matched_alias !== null && hit.name === "MIT")) {
    console.error("FAIL: rpc/search_entities did not return the MIT alias fact (also_known_as not wired?)");
    process.exit(1);
  }
  const alias = aliasHits.find((hit) => hit.name === "MIT" && hit.matched_alias !== null);
  console.log(`  alias hit: ${alias.name} → ${alias.matched_alias}`);
}
const ids = new Set(nodes.map((n) => n.id));
const duped = ids.size !== nodes.length;
const frankaId = nodes.find((n) => n.name === "Franka Emika")?.id;
const franka = edges.filter((e) => e.child_org_id === frankaId).length; // Franka Emika has two parent edges
if (duped) {
  console.error(`FAIL: tree_nodes has duplicate rows (${nodes.length} rows, ${ids.size} distinct orgs)`);
  process.exit(1);
}
if (nodes.length < 20 || edges.length < 5 || missing || franka < 2) {
  console.error("FAIL: expected ≥20 distinct nodes, ≥5 edges, Boston Dynamics facts, Franka 2 parent edges");
  process.exit(1);
}
console.log("views ok");
