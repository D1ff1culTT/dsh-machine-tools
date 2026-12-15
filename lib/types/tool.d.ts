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
import type { Context } from '@deepseek-ai/cordis';
import type { LedgerStore } from './store.js';
import type { ToolEntry } from './types.js';
/** The closed action list, in the order the description presents it. */
declare const ACTIONS: readonly ["list", "check", "declare", "update", "remove", "verify"];
/** One action name. */
type Action = (typeof ACTIONS)[number];
/** The canonical result value of one call. */
interface ToolResultValue {
    action: Action;
    /** Entries the action returned (list/check/verify) or wrote (declare/update). */
    entries: ToolEntry[];
    /** Total entries in the ledger after the call. */
    total: number;
    /** Present for `remove`: whether an entry was actually removed. */
    removed?: boolean;
    /** Human-facing note, used when the action changed nothing. */
    note?: string;
}
/**
 * Render one entry as model-facing text (the same content `check` returns,
 * formatted for reading).
 * @param entry - the ledger entry.
 * @returns the rendered block.
 */
export declare function renderEntry(entry: ToolEntry): string;
/**
 * Register the `machine_tools` tool on `ctx.tools`.
 * @param ctx - registrant context carrying the tool registry.
 * @param store - the ledger this tool reads and writes.
 */
export declare function registerTool(ctx: Context, store: LedgerStore): void;
/**
 * Render the canonical result for the model.
 * @param value - the tool's canonical value.
 * @returns model-facing text.
 */
export declare function renderResult(value: ToolResultValue): string;
export {};
