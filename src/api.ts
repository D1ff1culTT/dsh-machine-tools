/**
 * The browser-facing HTTP surface of the ledger.
 *
 * The sidebar dialog is plain page code, so it talks to the host over
 * same-origin JSON routes rather than through a generated RPC client. Every
 * route is loopback-only and bounded: the ledger is local user data, and this
 * surface exists for one page, not for the network.
 *
 * @module dsh-machine-tools/api
 */

import type { IncomingMessage, ServerResponse } from 'node:http'
import type { Context } from '@deepseek-ai/cordis'
import type { WebServer } from '@deepseek-ai/dsh-host-webserver'
import { applyEntryPatch, normalizeDraft, normalizeKind, normalizePatch, slugify } from './normalize.js'
import type { LedgerStore } from './store.js'
import type { LedgerStats, ToolEntry } from './types.js'
import { TOOL_KINDS } from './types.js'
import { isTrustedLedgerRequest } from './trust.js'
import { verifyAll } from './verify.js'

/** Largest accepted request body; a declaration is text, not an upload. */
const MAX_BODY_BYTES = 64 * 1024

/**
 * The `session` query parameter of one request, when present.
 * @param url - parsed request URL.
 * @returns the session id, or undefined.
 */
function sessionOf(url: URL): string | undefined {
  return url.searchParams.get('session') ?? undefined
}

/** One JSON response helper. */
function sendJson(res: ServerResponse, status: number, value: unknown): void {
  const body = JSON.stringify(value)
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'content-length': Buffer.byteLength(body),
  })
  res.end(body)
}

/**
 * Reject requests that are not bound to this machine's own authority.
 * @param req - incoming request.
 * @returns true when the request may proceed.
 */
function isLocal(req: IncomingMessage): boolean {
  return isTrustedLedgerRequest(req)
}

/**
 * Read and parse a bounded JSON body.
 * @param req - incoming request.
 * @returns the parsed value.
 * @throws {Error} when the body is too large, not valid JSON, or not an object.
 */
async function readJsonBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = []
  let size = 0
  for await (const chunk of req) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk as string)
    size += buffer.length
    if (size > MAX_BODY_BYTES) throw new Error('request body too large')
    chunks.push(buffer)
  }
  const text = Buffer.concat(chunks).toString('utf8')
  if (text.trim() === '') return {}
  const value: unknown = JSON.parse(text)
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new Error('request body must be a JSON object')
  }
  return value as Record<string, unknown>
}

/** Ledger counters for the dialog header. */
function statsOf(entries: readonly ToolEntry[], sessionId: string | undefined): LedgerStats {
  return {
    total: entries.length,
    mine: sessionId === undefined ? 0 : entries.filter(entry => entry.sessionId === sessionId).length,
    unavailable: entries.filter(entry => entry.available === false).length,
    unverified: entries.filter(entry => entry.available === undefined).length,
  }
}

/** The full payload the dialog loads in one request. */
export interface LedgerView {
  /** Entries, newest first. */
  entries: ToolEntry[]
  /** Counters for the header. */
  stats: LedgerStats
  /** Ledger file path, shown as provenance. */
  file: string
  /** Closed kind union, so the dialog's filter cannot drift from the host. */
  kinds: readonly string[]
}

/**
 * Register the ledger routes on the composed web server.
 * @param ctx - registrant context carrying `webServer`.
 * @param store - the ledger to expose.
 * @param prefix - absolute route prefix (no trailing slash).
 * @returns the disposer removing every route.
 */
export function registerApi(ctx: Context, store: LedgerStore, prefix: string): () => void {
  const server: WebServer = ctx.webServer
  const disposers: Array<() => void> = []

  /** Wrap one handler with the loopback guard and error containment. */
  const route = (handler: (req: IncomingMessage, res: ServerResponse) => Promise<void>): (req: IncomingMessage, res: ServerResponse) => Promise<void> => {
    return async (req, res) => {
      if (!isLocal(req)) {
        sendJson(res, 403, { error: 'this endpoint is bound to the local machine authority' })
        return
      }
      try {
        await handler(req, res)
      } catch (error) {
        // A malformed request is the caller's mistake; a filesystem failure is
        // ours. Only the former may echo its message — the latter names an
        // absolute path on this machine.
        if (error instanceof SyntaxError) {
          sendJson(res, 400, { error: `invalid JSON: ${error.message}` })
          return
        }
        const message = error instanceof Error ? error.message : String(error)
        const isInput = /^(value is too long|`name` is required|`summary` is required|`name` cannot be empty|`summary` cannot be empty|request body too large|request body must be a JSON object)/.test(message)
        if (isInput) {
          sendJson(res, 400, { error: message })
          return
        }
        ctx.logger.warn(error instanceof Error ? error : new Error(String(error)))
        sendJson(res, 500, { error: 'ledger operation failed' })
      }
    }
  }

  const view = async (sessionId: string | undefined): Promise<LedgerView> => {
    const { entries } = await store.list()
    return { entries, stats: statsOf(entries, sessionId), file: store.path, kinds: TOOL_KINDS }
  }

  disposers.push(server.register({
    kind: 'exact',
    path: `${prefix}/entries`,
    handler: route(async (req, res) => {
      if (req.method === 'GET') {
        const url = new URL(req.url ?? '/', 'http://x')
        sendJson(res, 200, await view(sessionOf(url)))
        return
      }
      if (req.method === 'POST') {
        const url = new URL(req.url ?? '/', 'http://x')
        const body = await readJsonBody(req) as Record<string, unknown>
        const draft = normalizeDraft({
          ...(typeof body.id === 'string' ? { id: body.id } : {}),
          name: String(body.name ?? ''),
          ...(typeof body.kind === 'string' ? { kind: normalizeKind(body.kind) } : {}),
          summary: String(body.summary ?? ''),
          ...(typeof body.install === 'string' ? { install: body.install } : {}),
          ...(typeof body.version === 'string' ? { version: body.version } : {}),
          ...(typeof body.path === 'string' ? { path: body.path } : {}),
          ...(Array.isArray(body.tags) ? { tags: body.tags.filter((tag): tag is string => typeof tag === 'string') } : {}),
          ...(typeof body.notes === 'string' ? { notes: body.notes } : {}),
        })
        const now = Date.now()
        // The duplicate check belongs inside the write lock; see store.create.
        const written = await store.create({
          ...draft,
          source: 'ui',
          createdAt: now,
          updatedAt: now,
        })
        if (!written.created) {
          sendJson(res, 409, { error: `an entry with id "${draft.id}" already exists` })
          return
        }
        sendJson(res, 200, await view(sessionOf(url)))
        return
      }
      sendJson(res, 405, { error: 'method not allowed' })
    }),
  }))

  disposers.push(server.register({
    kind: 'prefix',
    path: `${prefix}/entries`,
    handler: route(async (req, res) => {
      const url = new URL(req.url ?? '/', 'http://x')
      const remainder = url.pathname.slice(`${prefix}/entries/`.length)
      // Exactly one path segment, and it must already be the canonical slug.
      // `slugify` would otherwise turn `foo/bar` into `foo-bar` and let a
      // request address an entry it did not name.
      let id: string
      try {
        id = decodeURIComponent(remainder)
      } catch {
        sendJson(res, 400, { error: 'malformed entry id' })
        return
      }
      if (id === '' || id.includes('/') || slugify(id) !== id) {
        sendJson(res, 404, { error: 'no such entry' })
        return
      }
      const session = sessionOf(url)
      if (req.method === 'GET') {
        const current = await store.read()
        const entry = Object.hasOwn(current.entries, id) ? current.entries[id] : undefined
        if (entry === undefined) {
          sendJson(res, 404, { error: `no entry with id "${id}"` })
          return
        }
        sendJson(res, 200, entry)
        return
      }
      if (req.method === 'PATCH' || req.method === 'PUT') {
        const body = await readJsonBody(req) as Record<string, unknown>
        const patch = normalizePatch({
          ...(typeof body.name === 'string' ? { name: body.name } : {}),
          ...(typeof body.kind === 'string' ? { kind: normalizeKind(body.kind) } : {}),
          ...(typeof body.summary === 'string' ? { summary: body.summary } : {}),
          ...(body.install === null || typeof body.install === 'string' ? { install: body.install } : {}),
          ...(body.version === null || typeof body.version === 'string' ? { version: body.version } : {}),
          ...(body.path === null || typeof body.path === 'string' ? { path: body.path } : {}),
          ...(Array.isArray(body.tags) ? { tags: body.tags.filter((tag): tag is string => typeof tag === 'string') } : {}),
          ...(body.notes === null || typeof body.notes === 'string' ? { notes: body.notes } : {}),
        })
        const written = await store.update(id, existing => applyEntryPatch(existing, patch, Date.now()))
        if (written.entry === undefined) {
          sendJson(res, 404, { error: `no entry with id "${id}"` })
          return
        }
        sendJson(res, 200, await view(session))
        return
      }
      if (req.method === 'DELETE') {
        const removed = await store.remove(id)
        if (removed === undefined) {
          sendJson(res, 404, { error: `no entry with id "${id}"` })
          return
        }
        sendJson(res, 200, await view(session))
        return
      }
      sendJson(res, 405, { error: 'method not allowed' })
    }),
  }))

  disposers.push(server.register({
    kind: 'exact',
    path: `${prefix}/verify`,
    handler: route(async (req, res) => {
      if (req.method !== 'POST') {
        sendJson(res, 405, { error: 'method not allowed' })
        return
      }
      await verifyAll(store, Date.now())
      const url = new URL(req.url ?? '/', 'http://x')
      sendJson(res, 200, await view(sessionOf(url)))
    }),
  }))

  disposers.push(server.register({
    kind: 'exact',
    path: `${prefix}/export`,
    handler: route(async (req, res) => {
      if (req.method !== 'GET') {
        sendJson(res, 405, { error: 'method not allowed' })
        return
      }
      const { entries } = await store.list()
      const url = new URL(req.url ?? '/', 'http://x')
      if (url.searchParams.get('format') === 'json') {
        sendJson(res, 200, { version: 1, exportedAt: new Date().toISOString(), entries })
        return
      }
      const lines = [
        '# Machine tool ledger',
        '',
        `Exported ${new Date().toISOString()} from ${store.path}`,
        '',
        ...entries.flatMap(entry => [
          `## ${entry.name}${entry.version === undefined ? '' : ` v${entry.version}`}`,
          '',
          `- id: \`${entry.id}\``,
          `- kind: ${entry.kind}`,
          ...(entry.install === undefined ? [] : [`- install: \`${entry.install}\``]),
          ...(entry.path === undefined ? [] : [`- path: \`${entry.path}\``]),
          ...(entry.tags.length === 0 ? [] : [`- tags: ${entry.tags.join(', ')}`]),
          ...(entry.available === false ? ['- status: NOT FOUND on disk'] : []),
          '',
          entry.summary,
          ...(entry.notes === undefined ? [] : ['', entry.notes]),
          '',
        ]),
      ]
      const body = lines.join('\n')
      res.writeHead(200, {
        'content-type': 'text/markdown; charset=utf-8',
        'cache-control': 'no-store',
        'content-length': Buffer.byteLength(body),
      })
      res.end(body)
    }),
  }))

  return () => {
    for (const dispose of disposers.reverse()) dispose()
  }
}
