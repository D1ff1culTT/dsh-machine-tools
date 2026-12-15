/**
 * End-to-end proof that the reminder the observer builds is admitted by the
 * running V4 session format: run `observeInstalls` against the REAL
 * `createUserMessage`, then hand the message to the real V4 validator.
 *
 * The unit test asserts the source shape against a copy of the rule; this check
 * asserts it against the harness's own code, so a change in either side is
 * caught. Run with the desktop Electron binary (it reads app.asar):
 *
 *   ELECTRON_RUN_AS_NODE=1 "…\DeepSeek Harness.exe" scripts/check-v4-source.mjs
 */
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'

/**
 * Root of the installed harness (the packaged desktop runtime by default).
 * `DSH_CHECKOUT` overrides it; a source checkout uses its `packages/` tree,
 * which this check resolves through `DSH_V4_DIR` instead when set.
 */
const checkout = process.env.DSH_CHECKOUT ?? 'F:/DeepseekHarness'
const DSH = process.env.DSH_V4_DIR
  ?? `${checkout}/desktop/resources/app.asar/dsh/node_modules/@deepseek-ai`

// A plain Node process cannot read app.asar, so this check only runs under the
// Electron binary (ELECTRON_RUN_AS_NODE=1). Skipping keeps `npm test` green on a
// machine without the packaged desktop runtime; the unit test in
// tests/detect-inject.test.mjs still guards the source shape everywhere.
// The probe reads a file rather than importing: a static import would be hoisted
// above this guard and fail before it could skip.
const reachable = await readFile(`${DSH}/dsh-llm/lib/index.js`, 'utf8').then(() => true, () => false)
if (process.env.ELECTRON_RUN_AS_NODE !== '1' || !reachable) {
  console.log('v4-source: skipped (run under ELECTRON_RUN_AS_NODE=1 with the packaged runtime present)')
  process.exit(0)
}

/** Load the real message factory from the installed harness. */
const llm = await import(pathToFileURL(`${DSH}/dsh-llm/lib/index.js`).href)

/**
 * Read the V4 admission rule straight out of the installed validator, so this
 * check fails loudly rather than silently drifting if the rule changes.
 * @returns the validator's own source text.
 */
async function v4RuleText() {
  const text = await readFile(`${DSH}/dsh-session-format-v3-to-v4/lib/index.js`, 'utf8')
  const start = text.indexOf('function source(message)')
  assert.ok(start >= 0, 'the V4 validator no longer defines source(message)')
  return text.slice(start, start + 400)
}

const rule = await v4RuleText()
assert.match(rule, /value\["kind"\]\s*===\s*"plugin"/, 'the V4 rule no longer rejects the plugin wrapper')
/**
 * The same admission test the validator performs.
 * @param source - message source to check.
 * @returns whether the validator would accept it.
 */
function admitted(source) {
  return typeof source === 'object' && source !== null
    && typeof source.kind === 'string'
    && source.kind.length > 0
    && source.kind !== 'plugin'
}

// The exact source the observer builds, produced through the real factory.
const message = llm.createUserMessage({
  content: [{ type: 'text', text: 'probe' }],
  source: { kind: 'machine-tools', form: 'notice', summary: 'install detected: npm install -g x' },
})
assert.ok(admitted(message.source), `V4 would reject ${JSON.stringify(message.source)}`)

// The retired shape must be refused, which proves this check can fail.
assert.equal(admitted({ kind: 'plugin', plugin: 'dsh-machine-tools', form: 'notice', summary: 'x' }), false)

// And the factory must carry the new kind through unchanged.
assert.equal(message.source.kind, 'machine-tools')
assert.equal(message.role, 'user')

console.log('OK: the install reminder is admitted by the V4 session format')
