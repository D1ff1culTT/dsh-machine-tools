/**
 * Browser-bundle smoke: materialize `lib/client.js` through a fake
 * `window.__ModuleLoader__`, then render the sidebar entry and the dialog with
 * a stubbed fetch.
 *
 * This is the only check that the client artifact is well-formed at the
 * handoff the real page uses: the factory registers, every `require` hits the
 * module table, the stylesheet is injected once, and `apply` registers into the
 * slot the sidebar declares.
 *
 * The ui-primitives module is stubbed rather than imported: the published
 * package is an ESM bundle whose transitive CSS imports Node cannot execute,
 * and the page supplies the real module from its frozen table anyway. The stub
 * keeps this check focused on OUR bundle and component logic.
 *
 * Run: node scripts/smoke-client.mjs
 */
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { join } from 'node:path'

/**
 * The harness checkout supplying jsdom/react for this check. Falls back to a
 * local install, so the script is usable on a machine without the checkout.
 */
const checkout = process.env.DSH_CHECKOUT ?? 'F:/DeepseekHarness'
const jsdomAnchor = join(checkout, 'packages', 'client', 'ui-primitives', 'package.json')

let harnessRequire
try {
  harnessRequire = createRequire(jsdomAnchor)
  harnessRequire.resolve('jsdom')
} catch {
  try {
    harnessRequire = createRequire(join(process.cwd(), 'package.json'))
    harnessRequire.resolve('jsdom')
  } catch {
    console.log('smoke:client: skipped (no jsdom found; set DSH_CHECKOUT)')
    process.exit(0)
  }
}
const { JSDOM: JSDOMClass } = harnessRequire('jsdom')
const React = harnessRequire('react')
const ReactDOMClient = harnessRequire('react-dom/client')
const { act } = React

const dom = new JSDOMClass('<!doctype html><html><head></head><body><div id="root"></div></body></html>', {
  url: 'http://127.0.0.1:6333/',
  pretendToBeVisual: true,
})
globalThis.window = dom.window
globalThis.document = dom.window.document
Object.defineProperty(globalThis, 'navigator', { value: dom.window.navigator, configurable: true })
globalThis.HTMLElement = dom.window.HTMLElement
globalThis.Node = dom.window.Node
globalThis.Event = dom.window.Event
globalThis.KeyboardEvent = dom.window.KeyboardEvent
globalThis.MouseEvent = dom.window.MouseEvent
globalThis.requestAnimationFrame = (callback) => setTimeout(callback, 0)
globalThis.cancelAnimationFrame = (handle) => clearTimeout(handle)
globalThis.IS_REACT_ACT_ENVIRONMENT = true
dom.window.confirm = () => true
dom.window.open = () => null

/** A React primitive stand-in that keeps the rendered DOM inspectable. */
const h = React.createElement
const primitives = {
  Button: function Button({ children, icon: leading, ...rest }) {
    return h('button', { type: rest.type ?? 'button', ...rest }, leading, children)
  },
  Input: function Input({ icon: leading, ...rest }) { return h('input', rest) },
  Pill: function Pill({ active, children, ...rest }) { return h('button', { type: 'button', 'data-active': String(active ?? false), ...rest }, children) },
  Modal: function Modal({ open, onClose, title, children, footer }) {
    if (!open) return null
    return h('div', { role: 'dialog', 'aria-label': title },
      h('h2', null, title),
      h('button', { type: 'button', onClick: onClose }, 'close'),
      h('div', null, children),
      footer)
  },
  Tooltip: function Tooltip({ label, children }) { return h('span', { title: label }, children) },
}

const registry = new Map()
globalThis.window.__ModuleLoader__ = {
  load(handoff) {
    assert.equal(registry.has(handoff.id), false, `duplicate registration for ${handoff.id}`)
    registry.set(handoff.id, handoff.factory)
  },
}

const source = await readFile(new URL('../lib/client.js', import.meta.url), 'utf8')
new Function('window', source)(globalThis.window)

const handoff = registry.get('dsh-machine-tools')
assert.ok(handoff, 'client bundle registered its factory')

const moduleTable = {
  'react': React,
  'react/jsx-runtime': harnessRequire('react/jsx-runtime'),
  '@deepseek-ai/dsh-client-ui-primitives': primitives,
}
const exports = handoff((specifier) => {
  if (!(specifier in moduleTable)) throw new Error(`unexpected require("${specifier}")`)
  return moduleTable[specifier]
})

assert.equal(typeof exports.apply, 'function')
assert.deepEqual(exports.inject, ['slots', 'locale'])

// The style tag is created while the factory runs, which is what makes the
// loader claim it for this plugin and remove it on unload.
const styles = dom.window.document.querySelectorAll('style')
assert.equal(styles.length, 1)
assert.match(styles[0].textContent, /\.mt-trigger/)
assert.match(styles[0].textContent, /--dsw-alias-label-primary/)

const registered = []
const dictionaries = []
const ctx = {
  effect(callback) {
    const dispose = callback()
    return { dispose }
  },
  slots: {
    inject(slot, register) {
      assert.equal(slot, 'sidebar.footer.action')
      register()
    },
    register(meta, component) {
      registered.push({ meta, component })
      return () => {}
    },
  },
  locale: {
    register(namespace, dicts) {
      dictionaries.push({ namespace, dicts })
      return () => {}
    },
    bind() {
      return (key) => key
    },
  },
}

exports.apply(ctx)
assert.equal(dictionaries.length, 1)
assert.equal(dictionaries[0].namespace, 'machine-tools')
assert.ok(dictionaries[0].dicts.zh.entry)
assert.ok(dictionaries[0].dicts.en.entry)

const entry = registered.find(item => item.meta?.name === 'sidebar.footer.action')
assert.ok(entry, 'registered into sidebar.footer.action')
assert.equal(entry.meta.id, 'machine-tools')
assert.equal(entry.meta.locale, 'machine-tools')

const view = {
  entries: [{
    id: 'ripgrep',
    name: 'ripgrep',
    kind: 'cli',
    summary: 'Fast recursive search',
    install: 'winget install BurntSushi.ripgrep.MSVC',
    version: '14.1.1',
    tags: ['search'],
    source: 'session',
    createdAt: 1,
    updatedAt: 2,
    available: true,
  }],
  stats: { total: 1, mine: 0, unavailable: 0, unverified: 0 },
  file: 'C:/Users/me/.dsh/machine-tools/ledger.json',
  kinds: ['cli', 'library', 'service', 'config', 'other'],
}
const calls = []
globalThis.fetch = async (url, init) => {
  calls.push({ url: String(url), init })
  return {
    ok: true,
    status: 200,
    async text() { return JSON.stringify(view) },
  }
}

const t = (key) => key
// The real renderer hands every global slot the standard kit; `useSessions`
// selects from the session-list snapshot.
const useSessions = (selector) => selector({ current: undefined })
const Component = entry.component
const root = ReactDOMClient.createRoot(dom.window.document.getElementById('root'))
await act(async () => {
  root.render(React.createElement(Component, { wide: true, t, useSessions }))
})

assert.match(dom.window.document.body.textContent, /entry/)

const trigger = [...dom.window.document.querySelectorAll('button')].find(button => button.getAttribute('aria-label') === 'entry')
assert.ok(trigger, 'the sidebar entry rendered a button')
await act(async () => {
  trigger.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }))
})

assert.equal(calls.length, 1)
assert.match(calls[0].url, /\/machine-tools\/entries$/)
assert.match(dom.window.document.body.textContent, /ripgrep/)
assert.match(dom.window.document.body.textContent, /Fast recursive search/)
assert.match(dom.window.document.body.textContent, /14\.1\.1/)

await act(async () => { root.unmount() })

console.log('OK: client bundle materializes, registers, and renders the ledger dialog')
