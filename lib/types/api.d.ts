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
import type { Context } from '@deepseek-ai/cordis';
import type { LedgerStore } from './store.js';
import type { LedgerStats, ToolEntry } from './types.js';
/** The full payload the dialog loads in one request. */
export interface LedgerView {
    /** Entries, newest first. */
    entries: ToolEntry[];
    /** Counters for the header. */
    stats: LedgerStats;
    /** Ledger file path, shown as provenance. */
    file: string;
    /** Closed kind union, so the dialog's filter cannot drift from the host. */
    kinds: readonly string[];
}
/**
 * Register the ledger routes on the composed web server.
 * @param ctx - registrant context carrying `webServer`.
 * @param store - the ledger to expose.
 * @param prefix - absolute route prefix (no trailing slash).
 * @returns the disposer removing every route.
 */
export declare function registerApi(ctx: Context, store: LedgerStore, prefix: string): () => void;
