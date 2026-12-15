/**
 * Ledger identity and normalization rules, shared by the tool, the HTTP API,
 * and the prompt section so every surface agrees on what an id is.
 *
 * @module dsh-machine-tools/normalize
 */

import { TOOL_KINDS } from './types.js'
import type { ToolDraft, ToolEntry, ToolKind, ToolPatch } from './types.js'

/** Longest accepted id; a longer slug is truncated before uniqueness is resolved. */
const MAX_ID_LENGTH = 64

/**
 * Keys that are unsafe as a plain-object index: reading `entries[id]` for one
 * of these would hit `Object.prototype` instead of an own entry, so a
 * declaration named "constructor" would be misread as "already exists" and a
 * PATCH could write a stub entry that later fails to parse.
 */
const RESERVED_IDS = new Set([
  '__proto__', 'constructor', 'prototype', 'toString', 'valueOf', 'hasOwnProperty',
  'isPrototypeOf', 'propertyIsEnumerable', 'toLocaleString', '__defineGetter__',
  '__defineSetter__', '__lookupGetter__', '__lookupSetter__',
])

/** Longest accepted summary; the prompt is a summary surface, not a document. */
export const MAX_SUMMARY_LENGTH = 500

/** Longest accepted notes block. */
export const MAX_NOTES_LENGTH = 4000

/** Longest accepted install command/procedure. */
export const MAX_INSTALL_LENGTH = 2000

/** Longest accepted name or version. */
export const MAX_NAME_LENGTH = 120

/** Longest accepted tag. */
const MAX_TAG_LENGTH = 32

/** Most tags kept on one entry. */
const MAX_TAGS = 12

/**
 * Fold a display name into a stable, URL-safe ledger key.
 *
 * Letters and digits from any script are kept: a tool declared as "微信输入法"
 * should get an id derived from its name, not collapse to the generic `tool`
 * fallback that every other non-ASCII name would collide with. A name that
 * would be an Object.prototype key is namespaced instead of used verbatim.
 *
 * @param name - the declared name (or a preferred id).
 * @returns the normalized slug; `tool` when nothing usable remains.
 */
export function slugify(name: string): string {
  const slug = name
    .trim()
    .toLowerCase()
    .replace(/^@/, '')
    .replace(/[^\p{L}\p{N}._-]+/gu, '-')
    .replace(/^[-.]+|[-.]+$/g, '')
    .slice(0, MAX_ID_LENGTH)
    .replace(/[-.]+$/g, '')
  const folded = slug === '' ? 'tool' : slug
  // A reserved name keeps its meaning but is never usable as an own-property
  // key; namespace it so the declaration is still persisted under a safe id.
  return RESERVED_IDS.has(folded) ? `tool-${folded}` : folded
}

/**
 * Whether a value may be used as an entry key without touching the prototype.
 * @param id - candidate id (already a normalized slug).
 * @returns true when the id is a safe own-property key.
 */
export function isSafeEntryId(id: string): boolean {
  return id !== '' && !RESERVED_IDS.has(id)
}

/**
 * Coerce a free-form kind to the closed union, defaulting to `other`.
 * @param value - candidate kind.
 * @returns a member of {@link TOOL_KINDS}.
 */
export function normalizeKind(value: string | undefined): ToolKind {
  if (value === undefined) return 'other'
  return (TOOL_KINDS as readonly string[]).includes(value) ? value as ToolKind : 'other'
}

/**
 * Trim and bound one optional text field.
 * @param value - raw value.
 * @param max - inclusive character bound.
 * @returns the trimmed value, or undefined when empty.
 * @throws {Error} when the value exceeds `max`.
 */
export function boundedText(value: string | undefined, max: number): string | undefined {
  if (value === undefined) return undefined
  const trimmed = value.trim()
  if (trimmed === '') return undefined
  if (trimmed.length > max) {
    throw new Error(`value is too long (${trimmed.length} > ${max} characters)`)
  }
  return trimmed
}

/**
 * Normalize a tag list: trim, drop empties and duplicates, bound each tag and
 * the list length.
 * @param tags - raw tags.
 * @returns the normalized list.
 */
export function normalizeTags(tags: readonly string[] | undefined): string[] {
  if (tags === undefined) return []
  const out: string[] = []
  const seen = new Set<string>()
  for (const raw of tags) {
    const tag = raw.trim().toLowerCase().slice(0, MAX_TAG_LENGTH)
    if (tag === '' || seen.has(tag)) continue
    seen.add(tag)
    out.push(tag)
    if (out.length === MAX_TAGS) break
  }
  return out
}

/**
 * Trim one optional field and attach it only when it survived normalization.
 * @param target - object receiving the field.
 * @param key - field name.
 * @param value - raw value.
 * @param max - inclusive character bound.
 */
function putOptional<T extends object, K extends keyof T & string>(
  target: T,
  key: K,
  value: string | undefined,
  max: number,
): void {
  const text = boundedText(value, max)
  if (text !== undefined) target[key] = text as T[K]
}

/** A normalized declaration: every optional field present only when non-empty. */
export interface NormalizedDraft {
  id: string
  name: string
  kind: ToolKind
  summary: string
  install?: string
  version?: string
  path?: string
  tags: string[]
  notes?: string
}

/**
 * Validate and normalize a declaration.
 * @param draft - caller-supplied fields.
 * @returns the cleaned declaration, with a slug id and every optional field trimmed.
 * @throws {Error} on a missing name/summary or an over-long field.
 */
export function normalizeDraft(draft: ToolDraft): NormalizedDraft {
  const name = boundedText(draft.name, MAX_NAME_LENGTH)
  if (name === undefined) throw new Error('`name` is required')
  const summary = boundedText(draft.summary, MAX_SUMMARY_LENGTH)
  if (summary === undefined) throw new Error('`summary` is required')
  const out: NormalizedDraft = {
    id: slugify(draft.id ?? name),
    name,
    kind: normalizeKind(draft.kind),
    summary,
    tags: normalizeTags(draft.tags),
  }
  putOptional(out, 'install', draft.install, MAX_INSTALL_LENGTH)
  putOptional(out, 'version', draft.version, MAX_NAME_LENGTH)
  putOptional(out, 'path', draft.path, MAX_INSTALL_LENGTH)
  putOptional(out, 'notes', draft.notes, MAX_NOTES_LENGTH)
  return out
}

/** A normalized patch: `null` clears a field, absent leaves it untouched. */
export interface NormalizedPatch {
  name?: string
  kind?: ToolKind
  summary?: string
  install?: string | null
  version?: string | null
  path?: string | null
  tags?: string[]
  notes?: string | null
}

/**
 * Validate and normalize a patch.
 * @param patch - caller-supplied changes.
 * @returns the cleaned patch, ready to merge onto an entry.
 * @throws {Error} on an over-long field, an empty required field, or an invalid kind.
 */
export function normalizePatch(patch: ToolPatch): NormalizedPatch {
  const out: NormalizedPatch = {}
  if (patch.name !== undefined) {
    const name = boundedText(patch.name, MAX_NAME_LENGTH)
    if (name === undefined) throw new Error('`name` cannot be empty')
    out.name = name
  }
  if (patch.kind !== undefined) out.kind = normalizeKind(patch.kind)
  if (patch.summary !== undefined) {
    const summary = boundedText(patch.summary, MAX_SUMMARY_LENGTH)
    if (summary === undefined) throw new Error('`summary` cannot be empty')
    out.summary = summary
  }
  // Null clears; text sets; an empty string clears too, because a blank field
  // and an absent one mean the same thing to every reader.
  if (patch.install !== undefined) out.install = patch.install === null ? null : (boundedText(patch.install, MAX_INSTALL_LENGTH) ?? null)
  if (patch.version !== undefined) out.version = patch.version === null ? null : (boundedText(patch.version, MAX_NAME_LENGTH) ?? null)
  if (patch.path !== undefined) out.path = patch.path === null ? null : (boundedText(patch.path, MAX_INSTALL_LENGTH) ?? null)
  if (patch.notes !== undefined) out.notes = patch.notes === null ? null : (boundedText(patch.notes, MAX_NOTES_LENGTH) ?? null)
  if (patch.tags !== undefined) out.tags = normalizeTags(patch.tags)
  return out
}

/**
 * Merge a normalized patch onto an existing entry.
 *
 * One implementation for both writers (the tool and the HTTP API): the two
 * surfaces must not be able to disagree about what "clear this field" means.
 *
 * @param entry - current entry.
 * @param patch - normalized patch (`null` clears a field, absent leaves it).
 * @param now - commit timestamp.
 * @returns the next entry (a new object; the input is not mutated).
 */
export function applyEntryPatch(entry: ToolEntry, patch: NormalizedPatch, now: number): ToolEntry {
  const next: ToolEntry = { ...entry, updatedAt: now }
  if (patch.name !== undefined) next.name = patch.name
  if (patch.kind !== undefined) next.kind = patch.kind
  if (patch.summary !== undefined) next.summary = patch.summary
  if (patch.tags !== undefined) next.tags = patch.tags
  const assign = (key: 'install' | 'version' | 'path' | 'notes', value: string | null | undefined): void => {
    if (value === undefined) return
    if (value === null) delete next[key]
    else next[key] = value
  }
  assign('install', patch.install)
  assign('version', patch.version)
  assign('path', patch.path)
  assign('notes', patch.notes)
  return next
}
