/**
 * Runtime-contract check for the browser bundle.
 *
 * Two things about the running harness are not visible to unit tests and have
 * already broken this plugin once:
 *
 * 1. `@deepseek-ai/dsh-client-ui-primitives` renames its icon exports between
 *    releases (`IconListPenOutline16` in 0.1.0-rc.x, `IconListPenOutlineMedium`
 *    in 0.2.x). A name that is absent is `undefined`, React throws "Element type
 *    is invalid", and the sidebar entry silently never appears. This bundle
 *    therefore imports only the stable component exports and draws its own
 *    glyphs; this check enforces that rule so a future edit cannot reintroduce
 *    the dependency.
 * 2. The primitives names that ARE imported must exist in the runtime. The
 *    package directory in a profile and the module the page actually serves are
 *    different builds, so the exported-name list is read from the packaged Web
 *    frontend when one is reachable.
 *
 * Run: node scripts/check-runtime-names.mjs
 */
import assert from 'node:assert/strict'
import { readFile, readdir } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { join } from 'node:path'

const ROOT = new URL('..', import.meta.url)
const SOURCES = ['src-client/MachineToolsEntry.tsx', 'src-client/LedgerDialog.tsx', 'src-client/icons.tsx']

/**
 * Names each source file imports from ui-primitives.
 * @returns {Promise<Map<string, string[]>>} file → imported names.
 */
async function primitivesImports() {
  const out = new Map()
  for (const file of SOURCES) {
    const text = await readFile(new URL(file, ROOT), 'utf8')
    const clause = text.match(/import\s*\{([^}]+)\}\s*from\s*'@deepseek-ai\/dsh-client-ui-primitives'/)
    out.set(file, clause === null ? [] : clause[1].split(',').map(name => name.trim()).filter(Boolean))
  }
  return out
}

/**
 * Names the local icon module exports.
 * @returns {Promise<Set<string>>} exported icon names.
 */
async function localIcons() {
  const text = await readFile(new URL('src-client/icons.tsx', ROOT), 'utf8')
  return new Set([...text.matchAll(/export\s+const\s+(Icon[A-Za-z0-9]+)/g)].map(match => match[1]))
}

/**
 * Export names the running primitives module provides, when discoverable.
 * @returns {Promise<Set<string> | undefined>} available names.
 */
async function availableNames() {
  const explicit = process.env.DSH_PRIMITIVES_JSON
  if (explicit !== undefined && existsSync(explicit)) {
    return new Set(JSON.parse(await readFile(explicit, 'utf8')))
  }
  const bundle = await locateFrontendBundle()
  if (bundle === undefined) return undefined
  const text = await readFile(bundle, 'utf8')
  const anchor = text.indexOf('IconListPenOutline')
  if (anchor < 0) return undefined
  const window = text.slice(Math.max(0, anchor - 40000), anchor + 40000)
  return new Set([...window.matchAll(/\b([A-Z][A-Za-z0-9_]*)\s*:/g)].map(match => match[1]))
}

/**
 * Locate a packaged Web frontend bundle.
 * @returns {Promise<string | undefined>} path to the JS bundle, if reachable.
 */
async function locateFrontendBundle() {
  const candidates = [process.env.DSH_FRONTEND_BUNDLE]
  if (process.env.DSH_FRONTEND_ASSETS !== undefined) candidates.push(process.env.DSH_FRONTEND_ASSETS)
  for (const candidate of candidates) {
    if (candidate === undefined || !existsSync(candidate)) continue
    if (candidate.endsWith('.js')) return candidate
    const files = (await readdir(candidate)).filter(name => name.startsWith('index-') && name.endsWith('.js'))
    if (files.length > 0) return join(candidate, files[0])
  }
  return undefined
}

const imports = await primitivesImports()
const icons = await localIcons()

// Rule 1: no icon imports from the package. Icons are ours, so a harness rename
// cannot blank the entry.
const iconImports = [...imports].flatMap(([file, names]) => names
  .filter(name => name.startsWith('Icon'))
  .map(name => `${file}: ${name}`))
assert.deepEqual(
  iconImports,
  [],
  'icons must come from ./icons.js, not ui-primitives — that package renames its icon exports between '
  + 'harness releases and a missing name renders as undefined: ' + iconImports.join(', '),
)

// Rule 2: every icon the components use is actually exported by ./icons.js.
const usedIcons = new Set()
for (const file of SOURCES) {
  const text = await readFile(new URL(file, ROOT), 'utf8')
  for (const match of text.matchAll(/<(Icon[A-Za-z0-9]+)\b/g)) usedIcons.add(match[1])
}
const missingLocal = [...usedIcons].filter(name => !icons.has(name))
assert.deepEqual(missingLocal, [], `components use icons ./icons.tsx does not export: ${missingLocal.join(', ')}`)

// Rule 3: the stable primitives names must exist in the runtime we ship against.
const required = [...new Set([...imports.values()].flat())].sort()
const available = await availableNames()
if (available === undefined) {
  console.log(`runtime-names: skipped (${required.length} primitives unverified; set DSH_FRONTEND_BUNDLE)`)
} else {
  const missing = required.filter(name => !available.has(name))
  assert.deepEqual(
    missing,
    [],
    `ui-primitives exports missing from the running harness: ${missing.join(', ')}`,
  )
  console.log(`runtime-names: ok (${required.length} primitives present, ${icons.size} local icons)`)
}
