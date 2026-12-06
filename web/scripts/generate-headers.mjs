#!/usr/bin/env node
/*
 * Copy the selected environment's Cloudflare Pages `_headers` template into
 * `web/dist/_headers` after Vite has built the artifact. The template stays the
 * single committed source; `web/dist` is generated and git-ignored.
 */
import { copyFileSync, existsSync, mkdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const WEB = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const ENV = process.env.HEADERS_ENV ?? 'dev'

if (ENV !== 'dev' && ENV !== 'prod') {
  console.error(`HEADERS_ENV must be dev or prod, got ${JSON.stringify(ENV)}`)
  process.exit(2)
}

const source = resolve(WEB, 'headers', `_headers.${ENV}`)
const target = resolve(WEB, 'dist', '_headers')

if (!existsSync(source)) {
  console.error(`missing header template: ${source}`)
  process.exit(2)
}

mkdirSync(dirname(target), { recursive: true })
copyFileSync(source, target)
console.log(`headers: ${ENV} -> web/dist/_headers`)
