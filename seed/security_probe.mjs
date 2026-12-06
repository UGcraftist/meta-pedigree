#!/usr/bin/env node
// T-018 tokenless / auth-boundary probe. Run after T-018:
//   make security-probe
//
// The other probes sign in (or send the anon JWT), so they cannot prove the
// "request with no token is refused" case. This probe sends no user token at
// all and asserts the platform answers 401 before PostgREST can resolve a role.
// It also checks that a response to a presented credential does not echo it.
//
// PROBE_ENV=dev (default) reads SUPABASE_*; PROBE_ENV=prod reads SUPABASE_PROD_*.
// Needs URL + ANON_KEY; SERVICE_ROLE_KEY is optional and only used for an Auth
// user inventory (counts only, never emails).

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const env = {};
try {
  for (const line of readFileSync(join(root, ".env"), "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]]) env[m[1]] = m[2].replace(/^['"]|['"]$/g, "");
  }
} catch {
  // no .env: environment variables are enough
}
Object.assign(env, Object.fromEntries(Object.entries(process.env).filter(([, v]) => v)));

const probeEnv = process.env.PROBE_ENV || "dev";
if (probeEnv !== "dev" && probeEnv !== "prod") {
  console.error("PROBE_ENV must be dev or prod");
  process.exit(2);
}
const prefix = probeEnv === "prod" ? "SUPABASE_PROD_" : "SUPABASE_";
const PROD_REF = "uuujfqygazlmtmiyxnkc";
const url = (env[`${prefix}URL`] || "").replace(/\/$/, "");
const anon = env[`${prefix}ANON_KEY`] || "";
const service = env[`${prefix}SERVICE_ROLE_KEY`] || "";
if (!url || !anon) {
  console.error(`${prefix}URL and ${prefix}ANON_KEY are required`);
  process.exit(2);
}
if (probeEnv === "prod") {
  let host;
  try {
    host = new URL(url).hostname;
  } catch {
    console.error(`PROBE_ENV=prod has an invalid URL: ${url}`);
    process.exit(2);
  }
  const loopback = process.env.PROBE_ALLOW_LOOPBACK === "1" && (host === "127.0.0.1" || host === "localhost");
  if (!loopback && host !== `${PROD_REF}.supabase.co`) {
    console.error(`PROBE_ENV=prod must target ${PROD_REF}.supabase.co (got ${host})`);
    process.exit(2);
  }
}
console.log(`security probe: ${probeEnv}`);

const failures = [];
function fail(msg) {
  console.error(`FAIL: ${msg}`);
  failures.push(msg);
}
function ok(msg) {
  console.log(`  ok  ${msg}`);
}
const FAKE_TOKEN = "probe-not-a-real-jwt";

async function request(path, { method = "GET", headers = {}, body } = {}) {
  let res;
  try {
    res = await fetch(`${url}${path}`, { method, headers, body, signal: AbortSignal.timeout(15000) });
  } catch (err) {
    return { status: 0, text: `network error: ${err?.cause?.message || err}` };
  }
  return { status: res.status, text: await res.text() };
}

function excerpt(text) {
  let out = text.replaceAll(FAKE_TOKEN, "<redacted-token>").replaceAll(anon, "<redacted-anon-key>");
  // service is optional; replaceAll("") would insert the placeholder everywhere.
  if (service) out = out.replaceAll(service, "<redacted-service-key>");
  return out.slice(0, 160);
}
function expect401(label, r) {
  if (r.status === 401) ok(`${label}: HTTP 401`);
  else fail(`${label}: expected 401, got ${r.status}: ${excerpt(r.text)}`);
}
function expect401NoEcho(label, r, secret) {
  expect401(label, r);
  if (r.text.includes(secret)) fail(`${label}: response echoed the presented credential`);
}

// 1. no apikey, no Authorization. This is the "missing token" request; it must
//    be rejected by the platform, not merely filtered by a view.
expect401(
  "tokenless GET tree_nodes",
  await request("/rest/v1/tree_nodes?select=id&limit=1"),
);
expect401(
  "tokenless POST rpc/facts_for",
  await request("/rest/v1/rpc/facts_for", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: "{}",
  }),
);

// 2. anon key present, no user Bearer: PostgREST resolves `anon`, and R1 has
//    revoked all data grants, so this is also a refusal (401/403, not 200).
{
  const r = await request("/rest/v1/tree_nodes?select=id&limit=1", {
    headers: { apikey: anon },
  });
  if ([401, 403].includes(r.status)) ok(`anon key without Bearer: HTTP ${r.status}`);
  else fail(`anon key without Bearer: expected 401/403, got ${r.status}: ${excerpt(r.text)}`);
  if (r.text.includes(anon)) fail("anon key without Bearer: response echoed the anon key");
}

// 3. a syntactically invalid Bearer with the anon key must not fall back to 200.
{
  const r = await request("/rest/v1/tree_nodes?select=id&limit=1", {
    headers: { apikey: anon, authorization: `Bearer ${FAKE_TOKEN}` },
  });
  expect401NoEcho("invalid Bearer", r, FAKE_TOKEN);
}

// 4. Auth inventory: prove the editor account exists. Counts only; the probe
//    never prints emails, ids, tokens or passwords.
if (service) {
  const r = await request("/auth/v1/admin/users?per_page=200", {
    headers: { apikey: service, authorization: `Bearer ${service}` },
  });
  if (r.status === 200) {
    let users = [];
    try {
      users = JSON.parse(r.text).users ?? [];
    } catch {
      fail("auth inventory: response was not JSON");
    }
    const editors = users.filter((u) => u?.app_metadata?.role === "editor");
    console.log(`  auth inventory: ${users.length} user(s), ${editors.length} editor(s)`);
    if (editors.length !== 1) fail(`auth inventory: expected exactly one editor, found ${editors.length}`);
  } else {
    fail(`auth inventory: GET /auth/v1/admin/users returned ${r.status}`);
  }
} else {
  console.log("  skip auth inventory (SUPABASE_SERVICE_ROLE_KEY not set)");
}

if (failures.length) {
  console.error(`\nsecurity-probe failed: ${failures.length} check(s)`);
  process.exit(1);
}
console.log("\nsecurity probe ok: tokenless requests are refused; presented credentials are not echoed");
