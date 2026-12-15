import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { createServer, request as httpRequest } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, before, test } from 'node:test'
import { Context } from '@deepseek-ai/cordis'
import SystemPrompt from '@deepseek-ai/dsh-system-prompt'
import ToolRuntime from '@deepseek-ai/dsh-tools'
import * as MachineTools from '../lib/index.js'

/**
 * Boot the real services the plugin declares and return the composed context.
 * The web server is a plain node:http server behind a tiny `webServer` shim:
 * the plugin only uses `register()`, and driving real HTTP keeps the route
 * assertions honest without binding a harness port.
 */
async function boot(t) {
  const directory = await mkdtemp(join(tmpdir(), 'dsh-machine-tools-e2e-'))
  t.after(() => rm(directory, { recursive: true, force: true }))
  const file = join(directory, 'ledger.json')

  const routes = []
  const server = createServer((req, res) => {
    const url = new URL(req.url ?? '/', 'http://x')
    const route = routes.find(candidate => candidate.kind === 'exact'
      ? candidate.path === url.pathname
      : url.pathname === candidate.path || url.pathname.startsWith(`${candidate.path}/`))
    if (route === undefined) {
      res.writeHead(404)
      res.end()
      return
    }
    Promise.resolve(route.handler(req, res)).catch((error) => {
      res.writeHead(500)
      res.end(String(error))
    })
  })
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  t.after(() => new Promise(resolve => server.close(resolve)))
  const port = server.address().port

  const webServer = {
    port,
    host: '127.0.0.1',
    register(route) {
      routes.push(route)
      return () => {
        const at = routes.indexOf(route)
        if (at !== -1) routes.splice(at, 1)
      }
    },
  }

  const ctx = new Context()
  await ctx.plugin(SystemPrompt, {})
  await ctx.plugin(ToolRuntime, { mode: 'native' })
  ctx.reflect.provide('webServer', webServer)
  await ctx.plugin(MachineTools, { file, prompt: { enabled: true, maxEntries: 10, maxChars: 2000 }, detectInstalls: false })

  return { ctx, file, base: `http://127.0.0.1:${port}/machine-tools` }
}

/** Call a JSON route. */
async function json(url, init) {
  const response = await fetch(url, init)
  return { status: response.status, body: await response.json() }
}

test('declares a tool through the model tool and surfaces it in the prompt', async (t) => {
  const { ctx } = await boot(t)
  const result = await ctx.tools.execute({
    callId: 'call-1',
    name: 'machine_tools',
    arguments: {
      action: 'declare',
      name: 'ripgrep',
      kind: 'cli',
      summary: 'Fast recursive search; prefer it over grep for large trees.',
      install: 'winget install BurntSushi.ripgrep.MSVC',
      version: '14.1.1',
      tags: ['search', 'rust'],
    },
    signal: AbortSignal.timeout(5000),
  })
  assert.equal(result.isError, false)
  assert.equal(result.value.entries[0].id, 'ripgrep')

  const assembly = await ctx.systemPrompt.assemble()
  const section = assembly.sections.find(entry => entry.name === 'machine-tools:ledger')
  assert.ok(section !== undefined)
  assert.match(section.text, /ripgrep v14\.1\.1 \(cli\)/)
  assert.match(section.text, /winget install BurntSushi\.ripgrep\.MSVC/)
})

test('check finds an entry by a word in its summary or tags', async (t) => {
  const { ctx } = await boot(t)
  await ctx.tools.execute({
    callId: 'c1',
    name: 'machine_tools',
    arguments: { action: 'declare', name: 'ripgrep', summary: 'Fast recursive search', tags: ['rust'] },
    signal: AbortSignal.timeout(5000),
  })
  const found = await ctx.tools.execute({
    callId: 'c2',
    name: 'machine_tools',
    arguments: { action: 'check', query: 'rust' },
    signal: AbortSignal.timeout(5000),
  })
  assert.equal(found.value.entries.length, 1)
  const missing = await ctx.tools.execute({
    callId: 'c3',
    name: 'machine_tools',
    arguments: { action: 'check', query: 'nothing-like-this' },
    signal: AbortSignal.timeout(5000),
  })
  assert.equal(missing.value.entries.length, 0)
  assert.match(missing.value.note, /No entry matches/)
})

test('declare refuses to overwrite an existing id', async (t) => {
  const { ctx } = await boot(t)
  const args = { action: 'declare', name: 'ripgrep', summary: 'one' }
  await ctx.tools.execute({ callId: 'a', name: 'machine_tools', arguments: args, signal: AbortSignal.timeout(5000) })
  const second = await ctx.tools.execute({ callId: 'b', name: 'machine_tools', arguments: args, signal: AbortSignal.timeout(5000) })
  assert.equal(second.isError, true)
  assert.match(second.content[0].text, /already exists/)
})

test('remove requires confirm and reports what it removed', async (t) => {
  const { ctx } = await boot(t)
  await ctx.tools.execute({
    callId: 'a', name: 'machine_tools',
    arguments: { action: 'declare', name: 'jq', summary: 'JSON processor' },
    signal: AbortSignal.timeout(5000),
  })
  const refused = await ctx.tools.execute({
    callId: 'b', name: 'machine_tools', arguments: { action: 'remove', id: 'jq' }, signal: AbortSignal.timeout(5000),
  })
  assert.equal(refused.isError, true)
  assert.match(refused.content[0].text, /confirm=true/)
  const removed = await ctx.tools.execute({
    callId: 'c', name: 'machine_tools', arguments: { action: 'remove', id: 'jq', confirm: true }, signal: AbortSignal.timeout(5000),
  })
  assert.equal(removed.isError, false)
  assert.equal(removed.value.removed, true)
})

test('the HTTP surface lists, creates, patches, and deletes entries', async (t) => {
  const { base } = await boot(t)
  const empty = await json(`${base}/entries`)
  assert.equal(empty.status, 200)
  assert.deepEqual(empty.body.entries, [])
  assert.equal(empty.body.stats.mine, 0)

  const created = await json(`${base}/entries`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name: 'ffmpeg', kind: 'cli', summary: 'Video transcoder', install: 'winget install ffmpeg', tags: ['video'] }),
  })
  assert.equal(created.status, 200)
  assert.equal(created.body.entries[0].id, 'ffmpeg')
  assert.equal(created.body.stats.total, 1)

  const duplicate = await json(`${base}/entries`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name: 'ffmpeg', summary: 'again' }),
  })
  assert.equal(duplicate.status, 409)

  const patched = await json(`${base}/entries/ffmpeg`, {
    method: 'PATCH',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ version: '7.1', install: null }),
  })
  assert.equal(patched.status, 200)
  assert.equal(patched.body.entries[0].version, '7.1')
  assert.equal(patched.body.entries[0].install, undefined)

  const exported = await fetch(`${base}/export`)
  assert.equal(exported.status, 200)
  assert.match(await exported.text(), /## ffmpeg v7\.1/)

  const deleted = await json(`${base}/entries/ffmpeg`, { method: 'DELETE' })
  assert.equal(deleted.status, 200)
  assert.equal(deleted.body.stats.total, 0)

  const missing = await json(`${base}/entries/ffmpeg`, { method: 'DELETE' })
  assert.equal(missing.status, 404)
})

/** One raw HTTP request, for headers `fetch` refuses to set (Host). */
function rawRequest(url, headers) {
  return new Promise((resolve, reject) => {
    const parsed = new URL(url)
    const request = httpRequest({
      host: parsed.hostname,
      port: parsed.port,
      path: parsed.pathname,
      method: 'GET',
      headers,
    }, (response) => {
      const chunks = []
      response.on('data', chunk => chunks.push(chunk))
      response.on('end', () => resolve({ status: response.statusCode, body: Buffer.concat(chunks).toString('utf8') }))
    })
    request.on('error', reject)
    request.end()
  })
}

test('the "this session" counter survives a mutation response', async (t) => {
  const { ctx, base } = await boot(t)
  // Declare through the tool as a real session id, so "mine" has something to count.
  await ctx.tools.execute({
    callId: 'a', name: 'machine_tools',
    arguments: { action: 'declare', name: 'alpha', summary: 'one' },
    signal: AbortSignal.timeout(5000),
    agent: { session: { id: 'session-a' } },
  })
  const withSession = await json(`${base}/entries?session=session-a`)
  assert.equal(withSession.body.stats.mine, 1)
  // A UI-created entry has no session id, so it never counts as "mine".
  const created = await json(`${base}/entries?session=session-a`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name: 'beta', summary: 'two' }),
  })
  assert.equal(created.body.stats.mine, 1, 'the POST response keeps the session counter')
  // Every write response must carry the session back: the dialog replaces its
  // whole view with the response, so a dropped `session` resets "mine" to 0.
  const patched = await json(`${base}/entries/alpha?session=session-a`, {
    method: 'PATCH',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ version: '1.0' }),
  })
  assert.equal(patched.body.stats.mine, 1, 'PATCH response keeps the session counter')
  const verified = await json(`${base}/verify?session=session-a`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' })
  assert.equal(verified.body.stats.mine, 1, 'verify response keeps the session counter')
  const deleted = await json(`${base}/entries/beta?session=session-a`, { method: 'DELETE' })
  assert.equal(deleted.body.stats.mine, 1, 'DELETE response keeps the session counter')
})

test('a prototype-member id is rejected, never written', async (t) => {
  const { base } = await boot(t)
  // Neither PATCH nor DELETE may reach an Object.prototype member, let alone
  // write a stub entry that later fails to parse.
  const patched = await json(`${base}/entries/constructor`, {
    method: 'PATCH',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ version: '1' }),
  })
  assert.equal(patched.status, 404)
  const deleted = await json(`${base}/entries/__proto__`, { method: 'DELETE' })
  assert.equal(deleted.status, 404)
  const list = await json(`${base}/entries`)
  assert.equal(list.status, 200)
  assert.deepEqual(list.body.entries, [])
})

test('a non-object JSON body is a 400, not a 500', async (t) => {
  const { base } = await boot(t)
  for (const body of ['null', '[]', '"text"', '5']) {
    const response = await json(`${base}/entries`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body,
    })
    assert.equal(response.status, 400, `body ${body} should be a 400`)
  }
})

test('the HTTP surface rejects a rebound Host header', async (t) => {
  const { base } = await boot(t)
  const rebound = await rawRequest(`${base}/entries`, { host: 'evil.example' })
  assert.equal(rebound.status, 403)
  const crossSite = await rawRequest(`${base}/entries`, { host: new URL(base).host, 'sec-fetch-site': 'cross-site' })
  assert.equal(crossSite.status, 403)
  const sameOrigin = await rawRequest(`${base}/entries`, { host: new URL(base).host })
  assert.equal(sameOrigin.status, 200)
})

test('the HTTP surface rejects a malformed body with a typed error', async (t) => {
  const { base } = await boot(t)
  const response = await fetch(`${base}/entries`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: '{ not json',
  })
  assert.equal(response.status, 400)
  assert.match((await response.json()).error, /JSON/)
})

test('verify probes a recorded absolute path and marks it present', async (t) => {
  const { ctx, base } = await boot(t)
  const nodePath = process.execPath
  await ctx.tools.execute({
    callId: 'a', name: 'machine_tools',
    arguments: { action: 'declare', name: 'node', summary: 'JavaScript runtime', path: nodePath },
    signal: AbortSignal.timeout(5000),
  })
  const verified = await json(`${base}/verify`, { method: 'POST' })
  assert.equal(verified.status, 200)
  assert.equal(verified.body.entries[0].available, true)
})

test('the tool is registered under its model-facing name and documented', async (t) => {
  const { ctx } = await boot(t)
  const definition = ctx.tools.get('machine_tools')
  assert.ok(definition !== undefined)
  assert.match(definition.description, /BEFORE installing/)
  assert.equal(definition.parameters.properties.action.enum.length, 6)
})

test('the prompt section is bounded by the configured entry cap', async (t) => {
  const { ctx } = await boot(t)
  for (let i = 0; i < 12; i++) {
    await ctx.tools.execute({
      callId: `c${i}`, name: 'machine_tools',
      arguments: { action: 'declare', name: `tool-${i}`, summary: `summary ${i}` },
      signal: AbortSignal.timeout(5000),
    })
  }
  const assembly = await ctx.systemPrompt.assemble()
  const section = assembly.sections.find(entry => entry.name === 'machine-tools:ledger')
  const listed = section.text.split('\n').filter(line => line.startsWith('- tool-'))
  assert.equal(listed.length, 10)
  assert.match(section.text, /and 2 more/)
})
