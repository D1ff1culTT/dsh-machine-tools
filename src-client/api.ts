/**
 * Fetch helpers for the ledger's same-origin routes.
 *
 * Paths are anchored on `document.baseURI`, not the origin: a deployment
 * mounted under a reverse-proxy prefix serves the UI from a subdirectory, and
 * root-absolute paths would escape that prefix.
 *
 * @module dsh-machine-tools/client/api
 */

import type { LedgerView, ToolEntry } from './types.js'

/** Route prefix owned by the host plugin. */
const PREFIX = '/machine-tools'

/**
 * Resolve one ledger route against the page's base URL.
 * @param path - route path after the plugin prefix.
 * @returns the pathname to fetch.
 */
export function api(path: string): string {
  const relative = `${PREFIX}${path}`.replace(/^\/+/, '')
  if (typeof document === 'undefined') return `/${relative}`
  return new URL(relative, document.baseURI).pathname
}

/** A response that could not be turned into a ledger payload. */
export class LedgerApiError extends Error {
  /**
   * @param message - server-provided message or a transport failure.
   * @param status - HTTP status, absent for network failures.
   */
  constructor(message: string, readonly status?: number) {
    super(message)
    this.name = 'LedgerApiError'
  }
}

/**
 * Read one JSON response, converting a non-2xx body into a typed error.
 * @param response - the fetch response.
 * @returns the parsed payload.
 * @throws {LedgerApiError} on a non-2xx status or an unparseable body.
 */
async function readJson<T>(response: Response): Promise<T> {
  const text = await response.text()
  let body: unknown = undefined
  if (text !== '') {
    try {
      body = JSON.parse(text)
    } catch {
      throw new LedgerApiError(`server returned invalid JSON (${response.status})`, response.status)
    }
  }
  if (!response.ok) {
    const message = typeof body === 'object' && body !== null && typeof (body as { error?: unknown }).error === 'string'
      ? (body as { error: string }).error
      : `request failed (${response.status})`
    throw new LedgerApiError(message, response.status)
  }
  return body as T
}

/**
 * Append the current session id to a route when one is known.
 * @param path - route path.
 * @param sessionId - current session, when the sidebar has one.
 * @returns the path with a `session` query parameter.
 */
function withSession(path: string, sessionId: string | undefined): string {
  return sessionId === undefined ? path : `${path}?session=${encodeURIComponent(sessionId)}`
}

/**
 * Load every entry plus the header counters.
 * @param sessionId - the session the sidebar is showing, used for the
 *   "this session" counter; omitted when no session is current.
 * @returns the ledger view.
 */
export async function loadLedger(sessionId?: string): Promise<LedgerView> {
  const response = await fetch(withSession(api('/entries'), sessionId), { cache: 'no-store' })
  return readJson<LedgerView>(response)
}

/**
 * Create one entry.
 * @param body - editor fields plus optional tags array.
 * @param sessionId - current session, so the refreshed view keeps its counter.
 * @returns the refreshed ledger view.
 */
export async function createEntry(body: Record<string, unknown>, sessionId?: string): Promise<LedgerView> {
  const response = await fetch(withSession(api('/entries'), sessionId), {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  })
  return readJson<LedgerView>(response)
}

/**
 * Patch one entry.
 * @param id - entry key.
 * @param body - changed fields.
 * @param sessionId - current session, so the refreshed view keeps its counter.
 * @returns the refreshed ledger view.
 */
export async function updateEntry(id: string, body: Record<string, unknown>, sessionId?: string): Promise<LedgerView> {
  const response = await fetch(withSession(api(`/entries/${encodeURIComponent(id)}`), sessionId), {
    method: 'PATCH',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  })
  return readJson<LedgerView>(response)
}

/**
 * Delete one entry.
 * @param id - entry key.
 * @param sessionId - current session, so the refreshed view keeps its counter.
 * @returns the refreshed ledger view.
 */
export async function deleteEntry(id: string, sessionId?: string): Promise<LedgerView> {
  const response = await fetch(withSession(api(`/entries/${encodeURIComponent(id)}`), sessionId), { method: 'DELETE' })
  return readJson<LedgerView>(response)
}

/**
 * Re-probe every recorded path/command on disk.
 * @param sessionId - current session, so the refreshed view keeps its counter.
 * @returns the refreshed ledger view.
 */
export async function verifyEntries(sessionId?: string): Promise<LedgerView> {
  const response = await fetch(withSession(api('/verify'), sessionId), {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: '{}',
  })
  return readJson<LedgerView>(response)
}

/**
 * Absolute URL of the Markdown export.
 * @returns the export path.
 */
export function exportUrl(): string {
  return api('/export')
}

/**
 * Convert an entry into editor fields.
 * @param entry - existing entry, or undefined for a blank form.
 * @returns the form state.
 */
export function formOf(entry: ToolEntry | undefined): import('./types.ts').EntryForm {
  return {
    name: entry?.name ?? '',
    kind: entry?.kind ?? 'cli',
    summary: entry?.summary ?? '',
    install: entry?.install ?? '',
    version: entry?.version ?? '',
    path: entry?.path ?? '',
    tags: entry?.tags.join(', ') ?? '',
    notes: entry?.notes ?? '',
  }
}
