/**
 * Re-probe every recorded entry against the disk.
 *
 * One implementation for the tool's `verify` action and the dialog's "check on
 * disk" button: two surfaces that re-probe the same entries must not disagree
 * about what "present" means.
 *
 * Only a probeable target is touched. A library, service, or multi-token
 * install procedure keeps its previous verdict instead of being marked
 * missing — "unknown" is the honest answer there, and overwriting it with a
 * false negative would teach later sessions that an installed tool is gone.
 *
 * @module dsh-machine-tools/verify
 */
import type { LedgerStore } from './store.js';
import type { ToolEntry } from './types.js';
/** Outcome of one verification pass. */
export interface VerifyOutcome {
    /** Entries whose on-disk state was re-probed and committed. */
    checked: ToolEntry[];
    /** Ledger size after the pass. */
    total: number;
}
/**
 * Probe and commit every entry that names a probeable path or command.
 * @param store - the ledger to verify.
 * @param now - commit timestamp for `verifiedAt`.
 * @returns the entries actually probed and the ledger's size.
 */
export declare function verifyAll(store: LedgerStore, now: number): Promise<VerifyOutcome>;
