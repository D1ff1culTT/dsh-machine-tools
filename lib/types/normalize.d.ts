/**
 * Ledger identity and normalization rules, shared by the tool, the HTTP API,
 * and the prompt section so every surface agrees on what an id is.
 *
 * @module dsh-machine-tools/normalize
 */
import type { ToolDraft, ToolEntry, ToolKind, ToolPatch } from './types.js';
/** Longest accepted summary; the prompt is a summary surface, not a document. */
export declare const MAX_SUMMARY_LENGTH = 500;
/** Longest accepted notes block. */
export declare const MAX_NOTES_LENGTH = 4000;
/** Longest accepted install command/procedure. */
export declare const MAX_INSTALL_LENGTH = 2000;
/** Longest accepted name or version. */
export declare const MAX_NAME_LENGTH = 120;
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
export declare function slugify(name: string): string;
/**
 * Whether a value may be used as an entry key without touching the prototype.
 * @param id - candidate id (already a normalized slug).
 * @returns true when the id is a safe own-property key.
 */
export declare function isSafeEntryId(id: string): boolean;
/**
 * Coerce a free-form kind to the closed union, defaulting to `other`.
 * @param value - candidate kind.
 * @returns a member of {@link TOOL_KINDS}.
 */
export declare function normalizeKind(value: string | undefined): ToolKind;
/**
 * Trim and bound one optional text field.
 * @param value - raw value.
 * @param max - inclusive character bound.
 * @returns the trimmed value, or undefined when empty.
 * @throws {Error} when the value exceeds `max`.
 */
export declare function boundedText(value: string | undefined, max: number): string | undefined;
/**
 * Normalize a tag list: trim, drop empties and duplicates, bound each tag and
 * the list length.
 * @param tags - raw tags.
 * @returns the normalized list.
 */
export declare function normalizeTags(tags: readonly string[] | undefined): string[];
/** A normalized declaration: every optional field present only when non-empty. */
export interface NormalizedDraft {
    id: string;
    name: string;
    kind: ToolKind;
    summary: string;
    install?: string;
    version?: string;
    path?: string;
    tags: string[];
    notes?: string;
}
/**
 * Validate and normalize a declaration.
 * @param draft - caller-supplied fields.
 * @returns the cleaned declaration, with a slug id and every optional field trimmed.
 * @throws {Error} on a missing name/summary or an over-long field.
 */
export declare function normalizeDraft(draft: ToolDraft): NormalizedDraft;
/** A normalized patch: `null` clears a field, absent leaves it untouched. */
export interface NormalizedPatch {
    name?: string;
    kind?: ToolKind;
    summary?: string;
    install?: string | null;
    version?: string | null;
    path?: string | null;
    tags?: string[];
    notes?: string | null;
}
/**
 * Validate and normalize a patch.
 * @param patch - caller-supplied changes.
 * @returns the cleaned patch, ready to merge onto an entry.
 * @throws {Error} on an over-long field, an empty required field, or an invalid kind.
 */
export declare function normalizePatch(patch: ToolPatch): NormalizedPatch;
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
export declare function applyEntryPatch(entry: ToolEntry, patch: NormalizedPatch, now: number): ToolEntry;
