/**
 * Install-observation tests: the reminder `observeInstalls` injects must carry
 * a source a V4 session will actually accept.
 *
 * Why this is a separate file from detect.test.mjs: those tests cover command
 * pattern matching only, so nothing exercised the injection path. A reminder
 * with `source: { kind: 'plugin', ... }` therefore shipped and was rejected at
 * runtime by the V4 format validator — every install reminder was dropped, with
 * the failure swallowed by the observer's own `catch`.
 */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { observeInstalls } from '../src/detect.ts'

/**
 * Build the smallest context `observeInstalls` uses: a `tools/result` emitter.
 * @returns the context and a function firing one result event.
 */
function harness() {
  let listener
  const warnings = []
  const ctx = {
    on(event, handler) {
      assert.equal(event, 'tools/result')
      listener = handler
      return () => { listener = undefined }
    },
    logger: { warn: (...args) => { warnings.push(args.map(String).join(' ')) } },
  }
  return {
    ctx,
    warnings,
    /**
     * Fire one tool result.
     * @param name - tool name.
     * @param args - tool arguments.
     * @param options - result flags and a message sink.
     * @returns the injected messages.
     */
    fire(name, args, options = {}) {
      const injected = []
      const agent = {
        session: { id: options.sessionId ?? 'session-1' },
        inject: (message) => {
          if (options.injectThrows !== undefined) throw new Error('agent disposed')
          injected.push(message)
        },
      }
      listener({ name, arguments: args, agent }, { isError: options.isError ?? false })
      return injected
    },
  }
}

/**
 * The V4 admission rule, copied from `dsh-session-format-v3-to-v4`:
 * a source is accepted when it is a JSON object whose `kind` is a non-empty
 * string other than `'plugin'`.
 * @param source - message source to check.
 * @returns whether a V4 session would accept it.
 */
function admittedByV4(source) {
  return typeof source === 'object' && source !== null
    && typeof source.kind === 'string'
    && source.kind.length > 0
    && source.kind !== 'plugin'
}

test('an install reminder uses a V4 producer-owned source kind', () => {
  const { ctx, fire } = harness()
  observeInstalls(ctx)
  const injected = fire('bash', { command: 'npm install -g typescript' })

  assert.equal(injected.length, 1, 'one reminder for one install-shaped call')
  const { source } = injected[0]
  assert.ok(admittedByV4(source), `V4 would reject source ${JSON.stringify(source)}`)
  assert.equal(source.kind, 'machine-tools')
  // The retired wrapper fields are gone; a leftover `plugin` key would mean the
  // V3 shape survived the edit.
  assert.equal('plugin' in source, false, 'the V3 `plugin` field must not survive')
  // The notice form and its bounded summary are what the transcript renders.
  assert.equal(source.form, 'notice')
  assert.match(source.summary, /install detected: npm install -g typescript/)
})

test('a read-only command injects nothing', () => {
  const { ctx, fire } = harness()
  observeInstalls(ctx)
  assert.deepEqual(fire('bash', { command: 'npm ls -g' }), [])
})

test('a failed call injects nothing', () => {
  const { ctx, fire } = harness()
  observeInstalls(ctx)
  assert.deepEqual(fire('bash', { command: 'npm install -g x' }, { isError: true }), [])
})

test('non-shell tools are ignored', () => {
  const { ctx, fire } = harness()
  observeInstalls(ctx)
  assert.deepEqual(fire('read', { command: 'npm install -g x' }), [])
})

test('the same install is reminded once per session', () => {
  const { ctx, fire } = harness()
  observeInstalls(ctx)
  assert.equal(fire('bash', { command: 'pip install requests' }).length, 1)
  assert.equal(fire('bash', { command: 'pip install requests' }).length, 0, 'duplicate suppressed')
  assert.equal(fire('bash', { command: 'pip install requests' }, { sessionId: 'session-2' }).length, 1,
    'a different session gets its own reminder')
})

test('a failed inject is reported, not silently swallowed', () => {
  const { ctx, fire, warnings } = harness()
  observeInstalls(ctx)
  // A disposed agent throws from inject; the observer is advisory, so the call
  // must not escape, but the failure must reach the log — swallowing it is how
  // a rejected reminder (V4 source) hid for a whole release.
  assert.doesNotThrow(() => fire('bash', { command: 'npm install -g x' }, { injectThrows: true }))
  assert.equal(warnings.length, 1)
  assert.match(warnings[0], /agent disposed/)
})
