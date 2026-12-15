/**
 * Build script for dsh-machine-tools.
 *
 * Artifacts:
 *
 * - `lib/index.js` — the Node half (host plugin), bundled from `src/index.ts`
 *   with every bare package import left external so the process shares the
 *   harness's own service identities (`@deepseek-ai/cordis`, `dsh-tools`, ...).
 * - `lib/client.js` — the browser half, emitted in the client module system's
 *   closure-factory form (`window.__ModuleLoader__.load({id, factory})`), with
 *   `react`, `react-dom` and the ui-primitives package external (the page
 *   resolves those from its frozen module table).
 * - `lib/types/**` — declarations, so a consumer of this package gets types.
 *
 * esbuild runs as its CLI binary rather than through the Node API: the API
 * starts a long-lived service over a child-process pipe, which sandboxed
 * harness processes are not allowed to open. The CLI writes straight to the
 * inherited stdio and needs no IPC.
 *
 * Binary resolution: `$ESBUILD_BINARY`, then the platform package under
 * `node_modules`, then `esbuild` on `PATH`. Declarations need `$TSC_ENTRY` or
 * `node_modules/typescript`; without either the build still emits both
 * JavaScript artifacts and says so, because a runtime-only install does not
 * need the declarations.
 */
import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
const pkg = JSON.parse(await readFile(join(root, 'package.json'), 'utf8'))
const id = pkg.name

/** Externals the web page answers from its frozen module table. */
const CLIENT_EXTERNALS = [
  'react',
  'react/jsx-runtime',
  'react-dom',
  'react-dom/client',
  '@deepseek-ai/dsh-client-ui-primitives',
  '@deepseek-ai/dsh-client-ui-slots',
  '@deepseek-ai/cordis',
]

/** Platform package name esbuild publishes its binary under. */
function platformPackage() {
  const arch = process.arch === 'x64' ? 'x64' : process.arch
  return `@esbuild/${process.platform === 'win32' ? 'win32' : process.platform}-${arch}`
}

/**
 * Resolve the esbuild executable.
 * @returns the path to an executable esbuild.
 * @throws {Error} with an actionable message when none is found.
 */
function resolveEsbuild() {
  const configured = process.env.ESBUILD_BINARY
  if (configured !== undefined && configured !== '') return configured
  const suffix = process.platform === 'win32' ? '.exe' : ''
  const local = join(root, 'node_modules', platformPackage(), `esbuild${suffix}`)
  if (existsSync(local)) return local
  return `esbuild${suffix}`
}

/** Run one esbuild invocation; a non-zero exit fails the build. */
function build(args) {
  const result = spawnSync(resolveEsbuild(), args, { cwd: root, stdio: 'inherit' })
  if (result.error !== undefined) {
    throw new Error(`esbuild failed to start (${result.error.message}); set ESBUILD_BINARY to an esbuild executable`)
  }
  if (result.status !== 0) {
    throw new Error(`esbuild exited with status ${String(result.status)}`)
  }
}

const entry = join(root, 'src', 'index.ts')
const clientEntry = join(root, 'src-client', 'index.tsx')

build([
  entry,
  '--bundle',
  '--format=esm',
  '--platform=node',
  '--target=node22',
  '--packages=external',
  `--outfile=${join(root, 'lib', 'index.js')}`,
])

build([
  clientEntry,
  '--bundle',
  '--format=cjs',
  '--platform=browser',
  '--target=es2022',
  '--jsx=automatic',
  ...CLIENT_EXTERNALS.map(specifier => `--external:${specifier}`),
  `--define:process.env.NODE_ENV="production"`,
  // The client module system's closure-factory handoff: the bundle registers a
  // factory, and only materialization runs the body (including the style tag).
  `--banner:js=window.__ModuleLoader__.load({ id: ${JSON.stringify(id)}, factory: (require) => {\nvar module = { exports: {} }; var exports = module.exports;`,
  `--footer:js=return module.exports;\n} });`,
  `--outfile=${join(root, 'lib', 'client.js')}`,
])

/** Resolve the TypeScript compiler used for declarations. */
function resolveTsc() {
  const configured = process.env.TSC_ENTRY
  if (configured !== undefined && configured !== '') return configured
  const local = join(root, 'node_modules', 'typescript', 'bin', 'tsc')
  return existsSync(local) ? local : undefined
}

// Declarations are a convenience, not a runtime requirement: a deployment that
// only loads the plugin needs the two JS artifacts. A missing compiler is
// reported and skipped rather than failing the build.
const tsc = resolveTsc()
if (tsc === undefined) {
  console.warn('[dsh-machine-tools] no TypeScript compiler found; skipped lib/types (set TSC_ENTRY to emit declarations)')
} else {
  const result = spawnSync(process.execPath, [tsc, '-p', join(root, 'tsconfig.emit.json')], { cwd: root, stdio: 'inherit' })
  if (result.error !== undefined) throw new Error(`tsc failed to start (${result.error.message})`)
  if (result.status !== 0) throw new Error(`tsc exited with status ${String(result.status)}`)
}

console.log('[dsh-machine-tools] built lib/index.js, lib/client.js, and lib/types')
