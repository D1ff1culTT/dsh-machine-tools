/**
 * Wire types shared with the host half. This file is the client's view of
 * `/machine-tools/*`; it deliberately duplicates the small data model instead
 * of importing host modules, because a browser bundle can only import the
 * frozen module table's packages at runtime.
 *
 * @module dsh-machine-tools/client/types
 */

/** One ledger entry as the host serializes it. */
export interface ToolEntry {
  id: string
  name: string
  kind: string
  summary: string
  install?: string
  version?: string
  path?: string
  tags: string[]
  notes?: string
  sessionId?: string
  source: string
  createdAt: number
  updatedAt: number
  verifiedAt?: number
  available?: boolean
}

/** Counters rendered in the dialog header. */
export interface LedgerStats {
  total: number
  mine: number
  unavailable: number
  unverified: number
}

/** The payload `GET /machine-tools/entries` returns. */
export interface LedgerView {
  entries: ToolEntry[]
  stats: LedgerStats
  file: string
  kinds: string[]
}

/** Fields the editor submits when creating or updating an entry. */
export interface EntryForm {
  name: string
  kind: string
  summary: string
  install: string
  version: string
  path: string
  tags: string
  notes: string
}
