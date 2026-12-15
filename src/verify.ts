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

import { probeExecutable } from './probe.js'
import type { LedgerStore } from './store.js'
import type { ToolEntry } from './types.js'

/** Outcome of one verification pass. */
export interface VerifyOutcome {
  /** Entries whose on-disk state was re-probed and committed. */
  checked: ToolEntry[]
  /** Ledger size after the pass. */
  total: number
}

/**
 * Probe and commit every entry that names a probeable path or command.
 * @param store - the ledger to verify.
 * @param now - commit timestamp for `verifiedAt`.
 * @returns the entries actually probed and the ledger's size.
 */
export async function verifyAll(store: LedgerStore, now: number): Promise<VerifyOutcome> {
  const { entries } = await store.list()
  const findings: { id: string; available: boolean; verifiedAt: number }[] = []
  for (const entry of entries) {
    const probe = await probeExecutable(entry.path ?? entry.install)
    if (probe === undefined) continue
    findings.push({ id: entry.id, available: probe.available, verifiedAt: now })
  }
  // Merge only the probed fields onto whatever the file holds at commit time:
  // the entries list above was read before the probes ran, and writing it back
  // whole would resurrect an entry deleted meanwhile.
  const document = findings.length > 0 ? await store.applyAvailability(findings) : (await store.read())
  return {
    checked: findings
      .map(finding => {
        const entries = document.entries
        return Object.hasOwn(entries, finding.id) ? entries[finding.id] : undefined
      })
      .filter((entry): entry is ToolEntry => entry !== undefined),
    total: Object.keys(document.entries).length,
  }
}
