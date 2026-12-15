/**
 * Loader-composition smoke: compose the bundle patch through the harness's own
 * patch algorithm and resolve the host entry from inside a real profile.
 *
 * Unit and e2e tests boot the plugin's `apply` directly; this check covers the
 * packaging contract those tests cannot see:
 *
 * - `package.json` declares `dsh.bundle.patch` and `dsh.client.platform`;
 * - the patch file parses as a loader patch list and inserts one row;
 * - the inserted row's `name` resolves from the profile directory (the
 *   resolution context the Loader uses, which reaches
 *   `$DSH_HOME/profiles/node_modules` through the ordinary parent walk);
 * - the built host entry imports and exports `apply` + `inject`.
 *
 * Everything runs in-process: sandboxed harness processes may not open the
 * child-process pipes a spawned CLI would need.
 *
 * Run: node scripts/smoke-load.mjs
 */
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtemp, mkdir, cp, rm, writeFile, readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
const dshCheckout = process.env.DSH_CHECKOUT ?? 'F:/DeepseekHarness'
const boot = await import(pathToFileURL(join(dshCheckout, 'packages', 'boot', 'app-boot', 'lib', 'index.js')).href)

/**
 * The flat fallback directory a real DSH home maintains at
 * `$DSH_HOME/profiles/node_modules`: one entry per package the installation
 * provides, which the ordinary parent walk makes reachable from every profile.
 */
const fallbackSource = process.env.DSH_FALLBACK_MODULES
  ?? join(process.env.DSH_HOME ?? join(process.env.USERPROFILE ?? process.env.HOME ?? '', '.dsh'), 'profiles', 'node_modules')

/** Packages the host entry imports at load time (transitively, too). */
const HOST_DEPENDENCIES = [
  '@deepseek-ai/cordis',
  '@deepseek-ai/cordis-plugin-loader',
  '@deepseek-ai/cordis-plugin-include',
  '@deepseek-ai/cordis-plugin-group',
  '@deepseek-ai/cordis-plugin-timer',
  '@deepseek-ai/cosmokit',
  '@deepseek-ai/schemastery',
  '@deepseek-ai/dsh-atomic-write',
  '@deepseek-ai/dsh-home-paths',
  '@deepseek-ai/dsh-llm',
  '@deepseek-ai/dsh-scope',
  '@deepseek-ai/dsh-session',
  '@deepseek-ai/dsh-brand',
  '@deepseek-ai/dsh-system-prompt',
  '@deepseek-ai/dsh-tools',
  '@deepseek-ai/dsh-timeout',
  'zod',
]

const pkg = JSON.parse(await readFile(join(root, 'package.json'), 'utf8'))

/**
 * Compare two semver triples, treating a prerelease as lower than its release.
 * @param a - left version parts.
 * @param b - right version parts.
 * @returns -1, 0, or 1.
 */
function compareParts(a, b) {
  for (let index = 0; index < 3; index += 1) {
    const left = a.parts[index] ?? 0
    const right = b.parts[index] ?? 0
    if (left !== right) return left < right ? -1 : 1
  }
  // A prerelease sorts before the same core version's release.
  if (a.pre.length === 0 && b.pre.length > 0) return 1
  if (b.pre.length === 0 && a.pre.length > 0) return -1
  for (let index = 0; index < Math.max(a.pre.length, b.pre.length); index += 1) {
    const left = a.pre[index]
    const right = b.pre[index]
    if (left === undefined) return -1
    if (right === undefined) return 1
    if (left === right) continue
    const leftNumeric = /^\d+$/.test(left)
    const rightNumeric = /^\d+$/.test(right)
    if (leftNumeric && rightNumeric) return Number(left) < Number(right) ? -1 : 1
    if (leftNumeric !== rightNumeric) return leftNumeric ? -1 : 1
    return left < right ? -1 : 1
  }
  return 0
}

/**
 * Parse a version into comparable parts.
 * @param version - semver string, prerelease allowed.
 * @returns parsed parts.
 */
function parseVersion(version) {
  const [core, ...rest] = version.split('+')[0].split('-')
  return { parts: core.split('.').map(Number), pre: rest.length === 0 ? [] : rest.join('-').split('.') }
}

/**
 * Whether a range admits a version, for the `>=x <y` and `^x` forms this
 * manifest uses. Written out rather than pulling in semver: the harness
 * checkout has no reachable copy, and only these two forms are needed.
 * @param range - declared range.
 * @param version - installed version.
 * @returns whether the range admits the version.
 */
function admits(range, version) {
  const target = parseVersion(version)
  const alternatives = range.split('||').map(part => part.trim())
  return alternatives.some(alternative => {
    const comparators = alternative.split(/\s+/).filter(Boolean)
    return comparators.every(comparator => {
      const match = comparator.match(/^(>=|<=|>|<|=)?\^?(.+)$/)
      if (match === null) return false
      const operator = match[1] ?? ''
      const caret = comparator.includes('^')
      const bound = parseVersion(match[2])
      if (caret) {
        // ^0.x admits >=0.x and <0.(x+1); ^1.x admits <2.0.0.
        const upper = bound.parts[0] === 0
          ? { parts: [0, (bound.parts[1] ?? 0) + 1, 0], pre: [] }
          : { parts: [bound.parts[0] + 1, 0, 0], pre: [] }
        return compareParts(target, bound) >= 0 && compareParts(target, upper) < 0
      }
      const order = compareParts(target, bound)
      if (operator === '>=') return order >= 0
      if (operator === '>') return order > 0
      if (operator === '<=') return order <= 0
      if (operator === '<') return order < 0
      return order === 0
    })
  })
}

/**
 * Version of the dsh runtime this machine actually runs.
 *
 * Precedence: an explicit override, then the packaged desktop runtime, then the
 * profile fallback directory. The packaged runtime wins over the fallback
 * because the desktop app serves its own copy and never consults the profile's
 * `node_modules` for the harness packages themselves.
 * @returns {Promise<string>} the runtime version.
 */
async function runtimeVersionOf() {
  const explicit = process.env.DSH_RUNTIME_VERSION
  if (explicit !== undefined && explicit !== '') return explicit
  const candidates = [
    process.env.DSH_DESKTOP_ASAR !== undefined
      ? join(process.env.DSH_DESKTOP_ASAR, 'dsh', 'node_modules', '@deepseek-ai', 'dsh-tools', 'package.json')
      : undefined,
    join(fallbackSource, '@deepseek-ai', 'dsh-tools', 'package.json'),
  ].filter(candidate => candidate !== undefined)
  for (const candidate of candidates) {
    try {
      return JSON.parse(await readFile(candidate, 'utf8')).version
    } catch {
      // An app.asar path is invisible to plain Node; try the Electron binary,
      // which reads asar natively, before giving up on this candidate.
      const fromAsar = readAsarVersion(candidate)
      if (fromAsar !== undefined) return fromAsar
    }
  }
  throw new Error('cannot determine the dsh runtime version; set DSH_RUNTIME_VERSION')
}

/**
 * Read a package version out of an app.asar through the Electron binary.
 * @param path - candidate package.json path (may live inside app.asar).
 * @returns the version, or undefined when unreadable.
 */
function readAsarVersion(path) {
  if (!path.includes('.asar')) return undefined
  const electron = process.env.DSH_ELECTRON_BINARY ?? 'F:/DeepseekHarness/desktop/DeepSeek Harness.exe'
  try {
    const out = spawnSync(electron, ['-e', `process.stdout.write(require(${JSON.stringify(path)}).version)`], {
      encoding: 'utf8',
      env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' },
    })
    const version = (out.stdout ?? '').trim()
    return /^\d+\.\d+\.\d+/.test(version) ? version : undefined
  } catch {
    return undefined
  }
}

assert.equal(pkg.dsh?.bundle?.patch, './cordis.patch.yml', 'bundle manifest drifted')
assert.equal(pkg.dsh?.client?.platform, 'web', 'client manifest drifted')
assert.equal(pkg.type, 'module', 'the host entry must be ESM')

// The compatibility preflight disables a row whose `@deepseek-ai/dsh*` peers do
// not satisfy the running runtime, and it does so SILENTLY: the plugin never
// loads, no error names it, and the missing UI looks like a render bug. That is
// exactly how `^0.1.0-rc.5` peers broke this plugin on 0.2.1-rc.3, so assert
// the ranges admit the runtime that actually runs here.
//
// The version MUST come from the running harness, not from the profile's
// fallback node_modules: those carry the version the checkout was developed
// against (0.1.0-rc.5 here) while the desktop runtime serves 0.2.1-rc.3, and
// reading the wrong one makes this guard pass while the plugin stays disabled.
const dshRuntimeVersion = await runtimeVersionOf()
const rejected = Object.entries(pkg.peerDependencies ?? {})
  .filter(([name]) => name === '@deepseek-ai/dsh' || name.startsWith('@deepseek-ai/dsh-'))
  .filter(([, range]) => !admits(range, dshRuntimeVersion))
  .map(([name, range]) => `${name}@${range}`)
assert.deepEqual(
  rejected,
  [],
  `peerDependencies reject the installed dsh ${dshRuntimeVersion}: ${rejected.join(', ')} — `
  + 'the compatibility preflight would silently disable this plugin',
)

const home = await mkdtemp(join(tmpdir(), 'dsh-machine-tools-smoke-'))
try {
  const profileDir = join(home, 'profiles', 'smoke')
  const installed = join(profileDir, 'node_modules', 'dsh-machine-tools')
  await mkdir(installed, { recursive: true })
  for (const item of ['package.json', 'cordis.patch.yml', 'lib']) {
    await cp(join(root, item), join(installed, item), { recursive: true })
  }

  // Mirror the fallback directory the harness heals at boot, so the profile is
  // a faithful resolution context rather than an empty one. Only the manifest
  // and the runtime halves are copied: a package's own node_modules is a pnpm
  // artifact this check does not need.
  for (const dependency of HOST_DEPENDENCIES) {
    const target = join(home, 'profiles', 'node_modules', dependency)
    await mkdir(target, { recursive: true })
    const sourceDir = join(fallbackSource, dependency)
    for (const item of ['package.json', 'lib', 'index.js', 'index.mjs', 'index.cjs']) {
      try {
        await cp(join(sourceDir, item), join(target, item), { recursive: true })
      } catch (error) {
        // Packages differ in layout (some ship only `index.js`, some only
        // `lib/`); an absent item is not a failure, only a missing package is.
        if (error.code !== 'ENOENT') throw error
      }
    }
  }

  // Compose exactly what the Loader composes: the bundle patch, then the
  // profile's own patch layer. `composeEntries` is the same call `boot()`
  // makes, so a malformed row fails here the same way.
  const patchText = await readFile(join(installed, 'cordis.patch.yml'), 'utf8')
  const yaml = await import(pathToFileURL(join(dshCheckout, 'node_modules', 'js-yaml', 'index.js')).href)
  const bundlePatches = yaml.load(patchText)
  assert.ok(Array.isArray(bundlePatches), 'cordis.patch.yml must be a top-level YAML array')

  const entries = boot.composeEntries([bundlePatches])
  const row = entries.find(entry => entry.id === 'machine-tools')
  assert.ok(row, `the patch inserted no machine-tools row: ${JSON.stringify(entries)}`)
  assert.equal(row.name, 'dsh-machine-tools')

  // Resolution from the profile directory, not from this checkout: that is the
  // context the Loader imports from, and the one a symlinked install breaks.
  const profileRequire = createRequire(join(profileDir, 'package.json'))
  const resolved = profileRequire.resolve('dsh-machine-tools')
  assert.match(resolved.replaceAll('\\', '/'), /profiles\/smoke\/node_modules\/dsh-machine-tools/)

  const host = await import(pathToFileURL(resolved).href)
  assert.equal(typeof host.apply, 'function', 'host entry has no apply export')
  assert.deepEqual([...host.inject], ['tools', 'systemPrompt'])

  // The client manifest must point at a bundle that exists.
  assert.equal(pkg.exports['./client'], './lib/client.js')
  const client = await readFile(join(installed, 'lib', 'client.js'), 'utf8')
  assert.match(client, /__ModuleLoader__\.load\(\{ id: "dsh-machine-tools"/)
  assert.match(client, /factory: \(require\) =>/)

  // Two mutually exclusive install modes must each compose exactly one row:
  //   bundle mode  — the profile lists `dsh-machine-tools` in `dsh.profile.bundles`,
  //                  so the harness applies the bundle's own patch file;
  //   patch mode   — the package is copied into the profile's node_modules and
  //                  the profile's own patch file inserts the row.
  // Doing both duplicates the id, which the Loader treats as a composition
  // error, so `scripts/install.ps1` refuses the patch row when the bundle is
  // already listed.
  const bundleMode = boot.composeEntries([bundlePatches])
  assert.equal(bundleMode.filter(entry => entry.id === 'machine-tools').length, 1, 'bundle mode composes one row')

  const profilePatch = yaml.load('- insert:\n    - id: machine-tools\n      name: dsh-machine-tools\n')
  const patchMode = boot.composeEntries([profilePatch])
  assert.equal(patchMode.filter(entry => entry.id === 'machine-tools').length, 1, 'patch mode composes one row')

  const both = boot.composeEntries([bundlePatches, profilePatch])
  assert.equal(both.filter(entry => entry.id === 'machine-tools').length, 2, 'the two modes must not be combined')

  // install.ps1 must converge a profile that carries BOTH declarations onto one
  // path. A package listed in `dependencies` is bundle-managed, and a leftover
  // patch-layer block is exactly what makes the plugin manager answer
  // "other configuration still uses this bundle's components" on uninstall.
  // Windows PowerShell only; skipped elsewhere.
  if (process.platform === 'win32') {
    const script = join(root, 'scripts', 'install.ps1')
    const profileName = 'smoke-install'
    const smokeDir = join(home, 'profiles', profileName)
    await mkdir(join(smokeDir, 'node_modules'), { recursive: true })
    await writeFile(join(smokeDir, 'package.json'), JSON.stringify({
      name: 'dsh-profile-smoke-install',
      dependencies: { 'dsh-machine-tools': 'link:/nowhere' },
      dsh: { profile: { bundles: ['@deepseek-ai/dsh-base'] } },
    }, null, 2))
    await writeFile(join(smokeDir, 'cordis.patch.yml'), [
      '# user layer',
      '- id: ui-chat',
      '  config:',
      '    transcriptView: detailed',
      '', '# dsh-machine-tools: begin', '- insert:', '    - id: machine-tools',
      '      name: dsh-machine-tools', '', '# dsh-machine-tools: end', '',
    ].join('\n'))

    const run = spawnSync('powershell', [
      '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', script,
      '-Profile', profileName, '-SkipBuild',
    ], { encoding: 'utf8', env: { ...process.env, DSH_HOME: home } })
    assert.equal(run.status, 0, `install.ps1 failed: ${run.stderr || run.stdout}`)

    const manifest = JSON.parse(await readFile(join(smokeDir, 'package.json'), 'utf8'))
    assert.deepEqual(
      manifest.dsh.profile.bundles,
      ['@deepseek-ai/dsh-base', 'dsh-machine-tools'],
      'the dependency should be selected in dsh.profile.bundles as a flat string list',
    )
    const cleaned = await readFile(join(smokeDir, 'cordis.patch.yml'), 'utf8')
    assert.equal(cleaned.includes('machine-tools'), false, 'the stale patch block must be removed')
    assert.match(cleaned, /id: ui-chat/, 'unrelated patch rows must survive')
  }

  console.log('OK: bundle manifest, patch layer, profile resolution, and client handoff all agree')
} finally {
  await rm(home, { recursive: true, force: true })
}
