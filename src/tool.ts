/**
 * The model-facing `machine_tools` tool: the write and query surface of the
 * ledger.
 *
 * Actions are one closed union so the model has exactly one shape to learn:
 * `list` / `check` are reads, `declare` / `update` / `remove` are writes, and
 * `verify` re-probes what is already recorded. Every write records the calling
 * session id, which is what makes "this session declared it" answerable later.
 *
 * @module dsh-machine-tools/tool
 */

import { defineTool } from '@deepseek-ai/dsh-tools'
import type { Context } from '@deepseek-ai/cordis'
import { applyEntryPatch, normalizeDraft, normalizePatch, slugify } from './normalize.js'
import { sortEntries } from './store.js'
import type { LedgerStore } from './store.js'
import { TOOL_KINDS } from './types.js'
import { TOOL_NAME } from './names.js'
import { verifyAll } from './verify.js'
import type { ToolEntry, ToolKind, ToolPatch } from './types.js'

/** The closed action list, in the order the description presents it. */
const ACTIONS = ['list', 'check', 'declare', 'update', 'remove', 'verify'] as const

/** One action name. */
type Action = (typeof ACTIONS)[number]

/** Longest free-text query accepted. */
const MAX_QUERY_LENGTH = 200

/** Default result cap for `list` / `check`. */
const DEFAULT_LIMIT = 20

/** Hard cap so one call cannot dump an unbounded ledger into a request. */
const MAX_LIMIT = 100

/** The canonical result value of one call. */
interface ToolResultValue {
  action: Action
  /** Entries the action returned (list/check/verify) or wrote (declare/update). */
  entries: ToolEntry[]
  /** Total entries in the ledger after the call. */
  total: number
  /** Present for `remove`: whether an entry was actually removed. */
  removed?: boolean
  /** Human-facing note, used when the action changed nothing. */
  note?: string
}

/** The definition's arguments, as the model supplies them. */
interface ToolArgs {
  action: Action
  query?: string
  id?: string
  name?: string
  kind?: ToolKind
  summary?: string
  install?: string
  version?: string
  path?: string
  tags?: string[]
  notes?: string
  limit?: number
  confirm?: boolean
}

/**
 * Whether one entry matches a free-text query.
 * @param entry - candidate entry.
 * @param query - lowercased query.
 * @returns true when any searchable field contains the query.
 */
function matches(entry: ToolEntry, query: string): boolean {
  if (query === '') return true
  const haystack = [
    entry.id,
    entry.name,
    entry.kind,
    entry.summary,
    entry.install ?? '',
    entry.version ?? '',
    entry.path ?? '',
    entry.notes ?? '',
    entry.tags.join(' '),
  ].join('\n').toLowerCase()
  return haystack.includes(query)
}

/**
 * Build the canonical value for one call.
 * @param action - the requested action.
 * @param entries - entries the action produced.
 * @param total - ledger size after the call.
 * @param extra - action-specific fields.
 * @returns the tool's canonical result.
 */
function resultValue(
  action: Action,
  entries: ToolEntry[],
  total: number,
  extra: { removed?: boolean; note?: string } = {},
): ToolResultValue {
  return {
    action,
    entries,
    total,
    ...(extra.removed !== undefined ? { removed: extra.removed } : {}),
    ...(extra.note !== undefined ? { note: extra.note } : {}),
  }
}

/**
 * Render one entry as model-facing text (the same content `check` returns,
 * formatted for reading).
 * @param entry - the ledger entry.
 * @returns the rendered block.
 */
export function renderEntry(entry: ToolEntry): string {
  const lines = [
    `${entry.name} [${entry.id}] — ${entry.kind}`,
    `  ${entry.summary}`,
  ]
  if (entry.version !== undefined) lines.push(`  version: ${entry.version}`)
  if (entry.install !== undefined) lines.push(`  install: ${entry.install}`)
  if (entry.path !== undefined) lines.push(`  path: ${entry.path}`)
  if (entry.tags.length > 0) lines.push(`  tags: ${entry.tags.join(', ')}`)
  if (entry.notes !== undefined) lines.push(`  notes: ${entry.notes}`)
  if (entry.available === false) lines.push('  status: NOT FOUND on disk')
  if (entry.available === true) lines.push('  status: present on disk')
  lines.push(`  declared: ${new Date(entry.createdAt).toISOString()}${entry.sessionId === undefined ? '' : ` by session ${entry.sessionId}`}`)
  return lines.join('\n')
}

/**
 * Resolve the entries a read action returns.
 * @param entries - all entries.
 * @param query - raw query.
 * @param limit - raw limit.
 * @returns the capped, filtered, display-ordered entries.
 */
function selectEntries(entries: ToolEntry[], query: string | undefined, limit: number | undefined): ToolEntry[] {
  const normalized = (query ?? '').trim().toLowerCase().slice(0, MAX_QUERY_LENGTH)
  const cap = Math.min(Math.max(Math.trunc(limit ?? DEFAULT_LIMIT), 1), MAX_LIMIT)
  return sortEntries(entries.filter(entry => matches(entry, normalized))).slice(0, cap)
}

/**
 * Register the `machine_tools` tool on `ctx.tools`.
 * @param ctx - registrant context carrying the tool registry.
 * @param store - the ledger this tool reads and writes.
 */
export function registerTool(ctx: Context, store: LedgerStore): void {
  ctx.tools.register(defineTool({
    name: TOOL_NAME,
    description:
      'Read and maintain the machine-wide tool ledger shared by every DeepSeek Harness session. '
      + 'BEFORE installing, downloading, upgrading, or configuring a tool, call action "check" (or "list") to see whether another session already did it — reuse that instead of installing twice. '
      + 'AFTER you install or configure a tool in this session, call action "declare" with its name, a one-line summary, the exact install command or absolute path, and the version, so every later session knows the machine already has it. '
      + 'Actions: "list" (all entries, optional query/limit), "check" (filtered lookup, same fields), "declare" (create; fails if the id exists), "update" (patch one entry by id), "remove" (delete by id; requires confirm=true), "verify" (re-probe recorded paths/commands on disk).',
    parameters: {
      action: {
        type: 'string',
        required: true,
        enum: [...ACTIONS],
        description: 'list | check | declare | update | remove | verify',
      },
      query: { type: 'string', description: 'Free-text filter for list/check (matches name, summary, path, command, tags).' },
      id: { type: 'string', description: 'Ledger id for update/remove (the slug shown in brackets by list).' },
      name: { type: 'string', description: 'Tool name for declare (e.g. `ripgrep`, `ffmpeg`, `playwright`).' },
      kind: {
        type: 'string',
        enum: [...TOOL_KINDS],
        description: 'declare/update: cli | library | service | config | other.',
      },
      summary: { type: 'string', description: 'One line another session needs: what this tool does and when to reach for it.' },
      install: { type: 'string', description: 'The exact command or procedure that makes it available again (e.g. `winget install BurntSushi.ripgrep.MSVC`).' },
      version: { type: 'string', description: 'Version you actually observed.' },
      path: { type: 'string', description: 'Absolute executable or install location, when known.' },
      tags: { type: 'array', items: { type: 'string' }, description: 'Search terms (ecosystem, language, purpose).' },
      notes: { type: 'string', description: 'Credentials, required flags, gotchas, or setup steps a later session must know.' },
      limit: { type: 'integer', description: 'list/check: maximum entries returned (default 20, max 100).' },
      confirm: { type: 'boolean', description: 'remove: must be true; a destructive call is refused without it.' },
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          action: { type: 'string', required: true, enum: [...ACTIONS] },
          entries: {
            type: 'array',
            required: true,
            items: {
              type: 'object',
              additionalProperties: false,
              properties: {
                id: { type: 'string', required: true },
                name: { type: 'string', required: true },
                kind: { type: 'string', required: true, enum: [...TOOL_KINDS] },
                summary: { type: 'string', required: true },
                install: { type: 'string' },
                version: { type: 'string' },
                path: { type: 'string' },
                tags: { type: 'array', required: true, items: { type: 'string' } },
                notes: { type: 'string' },
                sessionId: { type: 'string' },
                source: { type: 'string', required: true, enum: ['manual', 'session', 'ui'] },
                createdAt: { type: 'integer', required: true },
                updatedAt: { type: 'integer', required: true },
                verifiedAt: { type: 'integer' },
                available: { type: 'boolean' },
              },
            },
          },
          total: { type: 'integer', required: true },
          removed: { type: 'boolean' },
          note: { type: 'string' },
        },
      },
      render: (_args, value) => [{ type: 'text', text: renderResult(value) }],
    },
    async execute(args, exec) {
      const action = args.action
      const sessionId = exec.agent?.session.id
      const now = Date.now()

      if (action === 'list' || action === 'check') {
        const { entries, document } = await store.list()
        const selected = selectEntries(entries, args.query, args.limit)
        return resultValue(action, selected, Object.keys(document.entries).length, selected.length === 0
          ? { note: args.query === undefined ? 'The ledger is empty.' : `No entry matches ${JSON.stringify(args.query)}.` }
          : {})
      }

      if (action === 'verify') {
        const outcome = await verifyAll(store, now)
        return resultValue(action, outcome.checked, outcome.total, outcome.checked.length === 0
          ? { note: 'No entry records a probeable path or single-token command.' }
          : {})
      }

      if (action === 'declare') {
        if (args.name === undefined || args.summary === undefined) {
          throw new Error('declare requires `name` and `summary`')
        }
        const draft = normalizeDraft({
          ...(args.id !== undefined ? { id: args.id } : {}),
          name: args.name,
          ...(args.kind !== undefined ? { kind: args.kind } : {}),
          summary: args.summary,
          ...(args.install !== undefined ? { install: args.install } : {}),
          ...(args.version !== undefined ? { version: args.version } : {}),
          ...(args.path !== undefined ? { path: args.path } : {}),
          ...(args.tags !== undefined ? { tags: args.tags } : {}),
          ...(args.notes !== undefined ? { notes: args.notes } : {}),
        })
        const entry: ToolEntry = {
          ...draft,
          ...(sessionId !== undefined ? { sessionId } : {}),
          source: 'session',
          createdAt: now,
          updatedAt: now,
        }
        // The existence check runs inside the write lock: two sessions may
        // declare the same tool concurrently, and a read-then-put outside the
        // lock would let the second silently replace the first.
        const written = await store.create(entry)
        if (!written.created) {
          throw new Error(`a ledger entry with id ${JSON.stringify(draft.id)} already exists; use action "update" to change it`)
        }
        return resultValue(action, [entry], Object.keys(written.document.entries).length)
      }

      if (action === 'update') {
        if (args.id === undefined) throw new Error('update requires `id`')
        const id = slugify(args.id)
        const patch = normalizePatch({
          ...(args.name !== undefined ? { name: args.name } : {}),
          ...(args.kind !== undefined ? { kind: args.kind } : {}),
          ...(args.summary !== undefined ? { summary: args.summary } : {}),
          ...(args.install !== undefined ? { install: args.install } : {}),
          ...(args.version !== undefined ? { version: args.version } : {}),
          ...(args.path !== undefined ? { path: args.path } : {}),
          ...(args.tags !== undefined ? { tags: args.tags } : {}),
          ...(args.notes !== undefined ? { notes: args.notes } : {}),
        })
        if (Object.keys(patch).length === 0) {
          const current = await store.read()
          // Own-property lookup: `entries.constructor` is a function, not an entry.
          const existing = Object.hasOwn(current.entries, id) ? current.entries[id] : undefined
          if (existing === undefined) {
            throw new Error(`no ledger entry with id ${JSON.stringify(args.id)}; use action "list" to see ids`)
          }
          return resultValue(action, [existing], Object.keys(current.entries).length, { note: 'No fields supplied; nothing changed.' })
        }
        const written = await store.update(id, existing => applyEntryPatch(existing, patch, now))
        if (written.entry === undefined) {
          throw new Error(`no ledger entry with id ${JSON.stringify(args.id)}; use action "list" to see ids`)
        }
        return resultValue(action, [written.entry], Object.keys(written.document.entries).length)
      }

      // remove
      if (args.id === undefined) throw new Error('remove requires `id`')
      if (args.confirm !== true) {
        throw new Error(`remove is destructive: pass confirm=true to delete ${JSON.stringify(args.id)}`)
      }
      const removed = await store.remove(slugify(args.id))
      const after = await store.read()
      const total = Object.keys(after.entries).length
      if (removed === undefined) {
        return resultValue(action, [], total, {
          removed: false,
          note: `No ledger entry with id ${JSON.stringify(args.id)}.`,
        })
      }
      return resultValue(action, [removed], total, { removed: true })
    },
    presentCall: (args) => {
      const action = typeof args === 'object' && args !== null ? (args as { action?: unknown }).action : undefined
      return { card: 'generic', title: `machine_tools · ${typeof action === 'string' ? action : 'call'}`, kind: 'other' }
    },
  }))
}

/**
 * Render the canonical result for the model.
 * @param value - the tool's canonical value.
 * @returns model-facing text.
 */
export function renderResult(value: ToolResultValue): string {
  const head = `${value.action}: ${value.entries.length} entr${value.entries.length === 1 ? 'y' : 'ies'} shown, ${value.total} in the ledger.`
  if (value.note !== undefined) return `${head}\n${value.note}`
  if (value.entries.length === 0) return head
  return [head, '', ...value.entries.map(renderEntry)].join('\n')
}
