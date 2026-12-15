/**
 * `npm run check` in one process.
 *
 * The individual suites are plain Node test files run with type stripping;
 * this script runs them, the two smokes, and the type check in order and
 * reports one exit code. It exists because the harness sandbox forbids the
 * child-process pipes `node --test` uses to fan out to worker processes.
 */
import { spawnSync } from 'node:child_process'
import { readdirSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
const steps = []

/**
 * The harness checkout this machine builds against. Not a dependency of the
 * plugin (the harness provides the types), so a checkout without a local
 * install points at one explicitly.
 */
const dshCheckout = process.env.DSH_CHECKOUT ?? 'F:/DeepseekHarness'

/** The TypeScript compiler this checkout builds with. */
const tsc = process.env.TSC_ENTRY ?? join(dshCheckout, 'node_modules', 'typescript', 'bin', 'tsc')

/** `--import` accepts module specifiers, and a Windows drive path is not one. */
const hook = pathToFileURL(join(root, 'tests', 'register-hook.mjs')).href

const tests = readdirSync(join(root, 'tests'))
  .filter(name => name.endsWith('.test.mjs'))
  .sort()
  .map(name => [
    `tests/${name}`,
    ['--experimental-strip-types', '--import', hook, join(root, 'tests', name)],
  ])

steps.push(
  ['typecheck', [tsc, '-p', join(root, 'tsconfig.json'), '--noEmit']],
  ['build', [join(root, 'scripts', 'build.mjs')]],
  ...tests,
  ['smoke:client', [join(root, 'scripts', 'smoke-client.mjs')]],
  ['smoke:load', [join(root, 'scripts', 'smoke-load.mjs')]],
  ['runtime-names', [join(root, 'scripts', 'check-runtime-names.mjs')]],
  // The V4 source check needs the Electron binary (app.asar); it skips itself
  // when that binary is absent so a plain checkout still passes.
  ['v4-source', [join(root, 'scripts', 'check-v4-source.mjs')]],
)

let failed = 0
for (const [label, args] of steps) {
  const result = spawnSync(process.execPath, args, { cwd: root, stdio: 'inherit' })
  if (result.error !== undefined) {
    console.error(`${label}: ${result.error.message}`)
    failed++
    continue
  }
  if (result.status !== 0) {
    console.error(`${label}: failed (${String(result.status)})`)
    failed++
    continue
  }
  console.log(`${label}: ok`)
}

if (failed > 0) {
  console.error(`\n${failed} step(s) failed`)
  process.exitCode = 1
} else {
  console.log('\nall checks passed')
}
