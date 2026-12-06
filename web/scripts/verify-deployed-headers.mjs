#!/usr/bin/env node
/*
 * Verify the deployed Pages response against the committed template. This is
 * the deployed-response evidence T-018 deliberately left to T-019a/b.
 *
 * Scope: this reads the branch alias, not the deployment id printed by
 * wrangler. Every preview build is dev-backed, so a stale preview deployment
 * would still have to serve the dev-only CSP; T-019b will pin the prod proof.
 */
import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const WEB = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const [url, env] = process.argv.slice(2)

if (!url || (env !== 'dev' && env !== 'prod')) {
  console.error('usage: verify-deployed-headers.mjs <url> dev|prod')
  process.exit(2)
}

const lines = readFileSync(resolve(WEB, 'headers', `_headers.${env}`), 'utf8').split('\n')
if (lines[0] !== `# env: ${env}`) {
  console.error(`template is not stamped for ${env}`)
  process.exit(2)
}
const expected = new Map()
for (const line of lines.slice(2)) {
  if (!line.trim()) continue
  const key = line.slice(2).split(':', 1)[0]
  expected.set(key, line.slice(2).slice(key.length + 1).trim())
}

const response = await fetch(url, { method: 'HEAD', redirect: 'follow' })
if (response.status !== 200) {
  console.error(`HEAD ${url} returned ${response.status}`)
  process.exit(2)
}

for (const [key, value] of expected) {
  const actual = response.headers.get(key)
  if (actual !== value) {
    console.error(`${key}: got ${JSON.stringify(actual)}, expected ${JSON.stringify(value)}`)
    process.exit(2)
  }
}

console.log(`deployed headers ok: ${url} (${expected.size} headers, ${env})`)
