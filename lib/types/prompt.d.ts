/**
 * The machine-tool prompt section: the surface that makes every session aware
 * of what the machine already has.
 *
 * It is a *system-prompt section*, not dynamic context, because the fact is
 * stable, belongs in the cached prefix, and must be present before the model
 * decides to install anything. It is bounded twice (entry count and rendered
 * characters) so a large ledger cannot crowd out the task.
 *
 * The ledger is written by other sessions and by the user, so its text is
 * untrusted data inside a trusted prompt: every one-line field is collapsed to
 * a single line (a newline could forge a new prompt line), and the block is
 * explicitly labelled as recorded data rather than instructions.
 *
 * @module dsh-machine-tools/prompt
 */
import type { LedgerDocument, ToolEntry } from './types.js';
/** Entries rendered in the prompt before the rest are summarized as a count. */
export declare const DEFAULT_MAX_ENTRIES = 25;
/** Character bound for the rendered list body. */
export declare const DEFAULT_MAX_CHARS = 4000;
/** Options for {@link renderLedgerSection}. */
export interface RenderOptions {
    /** Maximum entries listed. */
    maxEntries: number;
    /** Maximum characters in the rendered body (header and footer excluded). */
    maxChars: number;
}
/**
 * Collapse every whitespace run (including newlines) to one space.
 *
 * The ledger is user-editable JSON: the parser rejects a non-string field, but
 * this runs on every prompt assembly and a crash here would take down the whole
 * request, so it coerces instead of trusting the static type.
 *
 * @param value - raw text from the ledger.
 * @returns one line with no embedded newlines.
 */
export declare function singleLine(value: unknown): string;
/**
 * One line for an entry: name, kind, version, summary, and how to get it.
 * @param entry - the ledger entry.
 * @returns a single prompt line.
 */
export declare function renderEntryLine(entry: ToolEntry): string;
/**
 * Render the complete section text.
 * @param document - current ledger document.
 * @param options - entry and character bounds.
 * @returns the section text; always non-empty (the guidance is the point).
 */
export declare function renderLedgerSection(document: LedgerDocument, options: RenderOptions): string;
