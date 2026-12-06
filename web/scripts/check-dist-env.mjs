#!/usr/bin/env node
/*
 * Pre-deploy guard: the built JS and the generated `_headers` must agree on the
 * environment, and must not contain the other Supabase project ref. CI cannot
 * run this: it builds without `.env.local`, so neither ref is inlined there.
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const WEB = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const ENV = process.argv[2]
const REFS = {
  dev: 'gwjyptxnlhbzzzqbpwbg',
  prod: 'uuujfqygazlmtmiyxnkc',
}

if (ENV !== 'dev' && ENV !== 'prod') {
  console.error('usage: check-dist-env.mjs dev|prod')
  process.exit(2)
}

const other = REFS[ENV === 'dev' ? 'prod' : 'dev']
const assets = join(WEB, 'dist', 'assets')
const headersPath = join(WEB, 'dist', '_headers')

if (!existsSync(assets)) {
  console.error(`missing build assets: ${assets}`)
  process.exit(2)
}
if (!existsSync(headersPath)) {
  console.error(`missing generated headers: ${headersPath}`)
  process.exit(2)
}

const js = readdirSync(assets).filter((name) => name.endsWith('.js'))
if (js.length === 0) {
  console.error(`no .js files in ${assets}`)
  process.exit(2)
}
const bundle = js.map((name) => readFileSync(join(assets, name), 'utf8')).join('\n')

if (!bundle.includes(REFS[ENV])) {
  console.error(`dist does not contain the ${ENV} Supabase ref`)
  process.exit(2)
}
if (bundle.includes(other)) {
  console.error(`dist contains the other environment's Supabase ref (${other})`)
  process.exit(2)
}

const headers = readFileSync(headersPath, 'utf8')
if (!headers.startsWith(`# env: ${ENV}\n`)) {
  console.error(`dist/_headers is not stamped for ${ENV}`)
  process.exit(2)
}
const csp = headers.match(/Content-Security-Policy: ([^\n]+)/)?.[1]
const connect = csp?.split(';').map((part) => part.trim()).find((part) => part.startsWith('connect-src '))
const expectedConnect = `connect-src 'self' https://${REFS[ENV]}.supabase.co wss://${REFS[ENV]}.supabase.co`
if (connect !== expectedConnect) {
  console.error(`dist/_headers connect-src is ${JSON.stringify(connect)}; expected ${JSON.stringify(expectedConnect)}`)
  process.exit(2)
}

console.log(`dist env ok: ${ENV}; connect-src only ${REFS[ENV]}.supabase.co`)
