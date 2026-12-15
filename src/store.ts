/**
 * The ledger store: one JSON document, atomic replacement, cross-process
 * writer lock, and a synchronous in-memory snapshot for prompt assembly.
 *
 * Reads for model/tool/UI answers always come from disk (another process may
 * have written since the last read). The prompt section needs a synchronous
 * answer, so it reads a cached snapshot that a file watcher refreshes; local
 * mutations refresh it immediately, which keeps the same process consistent
 * without waiting for a watcher tick.
 *
 * @module dsh-machine-tools/store
 */

import { mkdir, readFile, stat } from 'node:fs/promises'
import { watchFile, unwatchFile } from 'node:fs'
import { dirname } from 'node:path'
import { withFileLock, writeFileAtomic } from '@deepseek-ai/dsh-atomic-write'
import { isSafeEntryId } from './normalize.js'
import { emptyDocument, TOOL_KINDS, TOOL_SOURCES } from './types.js'
import type { LedgerDocument, ToolEntry } from './types.js'

/** Permission bits for the ledger file: user-private data, no group/world access. */
const FILE_MODE = 0o600

/** Permission bits for the directory holding it. */
const DIR_MODE = 0o700

/** How often the watcher polls for another process's write. */
const WATCH_INTERVAL_MS = 1000

/** What a mutation returns: the committed document and the entry it touched. */
export interface LedgerWriteResult {
  document: LedgerDocument
  entry: ToolEntry
}

/** A ledger read with the entries in stable display order. */
export interface LedgerSnapshot {
  document: LedgerDocument
  /** Entries sorted by `updatedAt` descending, then id. */
  entries: ToolEntry[]
}

/**
 * Parse a ledger document, tolerating absence and refusing corruption.
 * @param text - raw file content.
 * @returns the parsed document, or an empty one when the text is blank.
 * @throws {Error} when the JSON is malformed or its version is unsupported.
 */
export function parseDocument(text: string): LedgerDocument {
  if (text.trim() === '') return emptyDocument()
  const value: unknown = JSON.parse(text)
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new Error('ledger document is not an object')
  }
  const record = value as Record<string, unknown>
  if (record.version !== 1) {
    throw new Error(`unsupported ledger document version ${String(record.version)}`)
  }
  const rawEntries = record.entries
  if (typeof rawEntries !== 'object' || rawEntries === null || Array.isArray(rawEntries)) {
    throw new Error('ledger document `entries` is not an object')
  }
  const entries: Record<string, ToolEntry> = {}
  for (const [id, raw] of Object.entries(rawEntries as Record<string, unknown>)) {
    if (!isSafeEntryId(id)) {
      throw new Error(`ledger entry ${JSON.stringify(id)} uses an unsafe id`)
    }
    if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
      throw new Error(`ledger entry ${JSON.stringify(id)} is not an object`)
    }
    const entry = raw as Partial<ToolEntry>
    const name = entry.name
    const summary = entry.summary
    if (typeof name !== 'string' || typeof summary !== 'string') {
      throw new Error(`ledger entry ${JSON.stringify(id)} is missing name/summary`)
    }
    if (entry.kind !== undefined && !(TOOL_KINDS as readonly string[]).includes(entry.kind)) {
      throw new Error(`ledger entry ${JSON.stringify(id)} has an unknown kind ${JSON.stringify(entry.kind)}`)
    }
    if (entry.source !== undefined && !(TOOL_SOURCES as readonly string[]).includes(entry.source)) {
      throw new Error(`ledger entry ${JSON.stringify(id)} has an unknown source ${JSON.stringify(entry.source)}`)
    }
    for (const key of ['createdAt', 'updatedAt', 'verifiedAt'] as const) {
      const value = entry[key]
      if (value !== undefined && (typeof value !== 'number' || !Number.isFinite(value))) {
        throw new Error(`ledger entry ${JSON.stringify(id)} has a non-numeric ${key}`)
      }
    }
    // The prompt renderer calls string methods on these fields, so a hand-edited
    // ledger holding a number here would throw during prompt assembly and break
    // every session's request. Refuse it at the boundary instead.
    for (const key of ['install', 'version', 'path', 'notes', 'sessionId'] as const) {
      const value = entry[key]
      if (value !== undefined && typeof value !== 'string') {
        throw new Error(`ledger entry ${JSON.stringify(id)} has a non-string ${key}`)
      }
    }
    if (entry.available !== undefined && typeof entry.available !== 'boolean') {
      throw new Error(`ledger entry ${JSON.stringify(id)} has a non-boolean available`)
    }
    const optional = <K extends 'install' | 'version' | 'path' | 'notes' | 'sessionId' | 'verifiedAt' | 'available'>(
      key: K,
    ): Pick<ToolEntry, K> | Record<string, never> => {
      const value = entry[key]
      return value === undefined ? {} : { [key]: value } as Pick<ToolEntry, K>
    }
    entries[id] = {
      id,
      name,
      summary,
      kind: entry.kind ?? 'other',
      source: entry.source ?? 'manual',
      tags: Array.isArray(entry.tags) ? entry.tags.filter((tag): tag is string => typeof tag === 'string') : [],
      createdAt: entry.createdAt ?? 0,
      updatedAt: entry.updatedAt ?? 0,
      ...optional('install'),
      ...optional('version'),
      ...optional('path'),
      ...optional('notes'),
      ...optional('sessionId'),
      ...optional('verifiedAt'),
      ...optional('available'),
    }
  }
  return {
    version: 1,
    updatedAt: typeof record.updatedAt === 'number' ? record.updatedAt : 0,
    entries,
  }
}

/** Sort entries for display: most recently touched first, id as the tie-break. */
export function sortEntries(entries: Iterable<ToolEntry>): ToolEntry[] {
  return [...entries].sort((a, b) => (b.updatedAt - a.updatedAt) || a.id.localeCompare(b.id))
}

/**
 * Read one own entry by key.
 *
 * `entries[id]` alone would answer with `Object.prototype` members for ids like
 * `constructor` or `toString`: the caller would then treat a function as a
 * stored entry and merge a patch onto it, writing a stub that fails the next
 * parse. Own-property lookup closes that off while still addressing a real
 * own entry that happens to carry such a name.
 *
 * @param entries - the document's entry map.
 * @param id - candidate key.
 * @returns the stored entry, or undefined when the id is absent.
 */
function ownEntry(entries: Record<string, ToolEntry>, id: string): ToolEntry | undefined {
  return Object.hasOwn(entries, id) ? entries[id] : undefined
}

/**
 * The file-backed ledger. One instance per plugin fiber; every mutation goes
 * through {@link mutate} so the lock, the commit, and the cache stay in step.
 */
export class LedgerStore {
  private snapshot: LedgerDocument = emptyDocument()
  private loaded = false
  private stopped = false
  private readonly onExternalChange = (): void => { void this.refresh() }
  private readonly file: string

  /**
   * @param file - absolute ledger path.
   */
  constructor(file: string) {
    this.file = file
  }

  /** Absolute ledger path (shown in the UI and the prompt header). */
  get path(): string {
    return this.file
  }

  /** Start the watcher and load the initial snapshot. */
  async start(): Promise<void> {
    await mkdir(dirname(this.file), { recursive: true, mode: DIR_MODE })
    // A corrupt file must not stop the watcher: an operator can repair it while
    // the process runs, and the next tick should pick the repair up. The read
    // failure still surfaces through every explicit tool/UI read.
    await this.refresh()
    // `start()` is async and the plugin may be disposed before it finishes;
    // installing the watcher after `stop()` would leak one per reload.
    if (this.stopped) return
    watchFile(this.file, { interval: WATCH_INTERVAL_MS, persistent: false }, this.onExternalChange)
  }

  /** Stop watching. Idempotent. */
  stop(): void {
    this.stopped = true
    unwatchFile(this.file, this.onExternalChange)
  }

  /** The cached document used by synchronous callers (prompt assembly). */
  cached(): LedgerDocument {
    return this.snapshot
  }

  /** Whether {@link start} has completed at least one read. */
  get ready(): boolean {
    return this.loaded
  }

  /**
   * Read the document from disk. A missing file is an empty ledger; a corrupt
   * file is reported, never silently replaced.
   * @returns the current document.
   */
  async read(): Promise<LedgerDocument> {
    try {
      const text = await readFile(this.file, 'utf8')
      const document = parseDocument(text)
      this.snapshot = document
      this.loaded = true
      return document
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
        this.snapshot = emptyDocument()
        this.loaded = true
        return this.snapshot
      }
      throw error
    }
  }

  /**
   * Read the document plus its entries in display order.
   * @returns the current snapshot.
   */
  async list(): Promise<LedgerSnapshot> {
    const document = await this.read()
    return { document, entries: sortEntries(Object.values(document.entries)) }
  }

  /**
   * Run one read-modify-write cycle under the cross-process lock, then commit
   * atomically and refresh the cache.
   * @param operation - receives the current document; returns the next document.
   * @returns the committed document.
   */
  private async mutate<T>(operation: (document: LedgerDocument) => { document: LedgerDocument; value: T }): Promise<{ document: LedgerDocument; value: T }> {
    // `withFileLock` creates its lock beside the target, so the directory must
    // exist before the first write. `writeFileAtomic` would create it, but only
    // after the lock — too late.
    await mkdir(dirname(this.file), { recursive: true, mode: DIR_MODE })
    const result = await withFileLock(this.file, async () => {
      const current = await this.read()
      const next = operation(current)
      await writeFileAtomic(this.file, `${JSON.stringify(next.document, null, 2)}\n`, {
        mode: FILE_MODE,
        dirMode: DIR_MODE,
      })
      this.snapshot = next.document
      this.loaded = true
      return next
    })
    return result
  }

  /**
   * Insert or replace one entry unconditionally.
   *
   * This is the raw replace primitive (seeding and tests); the tool and the UI
   * use {@link create} and {@link update}, which keep their read-check-commit
   * inside one lock.
   *
   * @param entry - the complete entry to persist.
   * @returns the committed document and the stored entry.
   */
  async put(entry: ToolEntry): Promise<LedgerWriteResult> {
    if (!isSafeEntryId(entry.id)) {
      throw new Error(`refusing to store an entry under the unsafe id ${JSON.stringify(entry.id)}`)
    }
    const result = await this.mutate(document => {
      const document2: LedgerDocument = {
        version: 1,
        updatedAt: entry.updatedAt,
        entries: { ...document.entries, [entry.id]: entry },
      }
      return { document: document2, value: entry }
    })
    return { document: result.document, entry: result.value }
  }

  /**
   * Remove one entry.
   * @param id - entry key.
   * @returns the removed entry, or undefined when the id was absent.
   */
  async remove(id: string): Promise<ToolEntry | undefined> {
    const result = await this.mutate(document => {
      const existing = ownEntry(document.entries, id)
      if (existing === undefined) return { document, value: undefined }
      const entries = { ...document.entries }
      delete entries[id]
      return { document: { version: 1, updatedAt: Date.now(), entries }, value: existing }
    })
    return result.value
  }

  /**
   * Replace every entry whose id is listed, in one commit.
   *
   * The raw bulk-replace primitive (seeding and tests). Verification uses
   * {@link applyAvailability}, which merges only the probed fields instead of
   * writing back a snapshot read before the probes ran.
   *
   * @param entries - complete replacement entries.
   * @returns the committed document.
   */
  async putMany(entries: readonly ToolEntry[]): Promise<LedgerDocument> {
    for (const entry of entries) {
      if (!isSafeEntryId(entry.id)) {
        throw new Error(`refusing to store an entry under the unsafe id ${JSON.stringify(entry.id)}`)
      }
    }
    const result = await this.mutate(document => {
      const next = { ...document.entries }
      for (const entry of entries) next[entry.id] = entry
      return {
        document: { version: 1, updatedAt: Date.now(), entries: next },
        value: undefined,
      }
    })
    return result.document
  }

  /**
   * Insert one entry only when its id is still free.
   *
   * The existence check and the commit happen inside the same lock: a plain
   * read-then-put in the caller would let two sessions declaring the same tool
   * both pass the check and the later write would silently replace the first.
   *
   * @param entry - the complete entry to persist.
   * @returns whether it was inserted, plus the committed document.
   */
  async create(entry: ToolEntry): Promise<{ created: boolean; document: LedgerDocument }> {
    if (!isSafeEntryId(entry.id)) {
      throw new Error(`refusing to store an entry under the unsafe id ${JSON.stringify(entry.id)}`)
    }
    const result = await this.mutate(document => {
      if (ownEntry(document.entries, entry.id) !== undefined) {
        return { document, value: false }
      }
      return {
        document: { version: 1, updatedAt: entry.updatedAt, entries: { ...document.entries, [entry.id]: entry } },
        value: true,
      }
    })
    return { created: result.value, document: result.document }
  }

  /**
   * Patch one existing entry under the lock.
   * @param id - entry key.
   * @param change - receives the current entry and returns the next one.
   * @returns the patched entry, or undefined when the id is absent.
   */
  async update(id: string, change: (entry: ToolEntry) => ToolEntry): Promise<{ entry: ToolEntry | undefined; document: LedgerDocument }> {
    const result = await this.mutate(document => {
      const existing = ownEntry(document.entries, id)
      if (existing === undefined) return { document, value: undefined }
      const next = change(existing)
      return {
        document: { version: 1, updatedAt: next.updatedAt, entries: { ...document.entries, [id]: next } },
        value: next,
      }
    })
    return { entry: result.value, document: result.document }
  }

  /**
   * Apply availability results to the entries that still exist.
   *
   * A verification pass reads the whole ledger and then commits; by commit time
   * an entry may have been deleted or re-declared. Writing the whole snapshot
   * back would resurrect a deleted entry, so only the probed fields are merged
   * onto whatever the file holds now.
   *
   * @param results - per-id availability findings.
   * @returns the committed document.
   */
  async applyAvailability(
    results: readonly { id: string; available: boolean; verifiedAt: number }[],
  ): Promise<LedgerDocument> {
    const result = await this.mutate(document => {
      const entries = { ...document.entries }
      let changed = false
      for (const finding of results) {
        const existing = ownEntry(entries, finding.id)
        if (existing === undefined) continue
        entries[finding.id] = {
          ...existing,
          available: finding.available,
          verifiedAt: finding.verifiedAt,
        }
        changed = true
      }
      if (!changed) return { document, value: undefined }
      return { document: { version: 1, updatedAt: Date.now(), entries }, value: undefined }
    })
    return result.document
  }

  /** Re-read the file into the cache, swallowing a transient read failure. */
  private async refresh(): Promise<void> {
    try {
      await this.read()
    } catch {
      // A watcher tick that races a writer's rename can observe a truncated
      // read; the next tick or the next explicit read repairs the cache. A
      // persistent corruption still surfaces through every tool/UI read.
    }
  }

  /** Exposed for tests: whether the backing file exists. */
  async exists(): Promise<boolean> {
    try {
      await stat(this.file)
      return true
    } catch {
      return false
    }
  }
}
