/**
 * The sidebar footer entry: one row (or rail icon) that opens the ledger
 * dialog. The dialog is mounted with the entry so open/close is plain local
 * state; the modal itself portals to `document.body`.
 *
 * @module dsh-machine-tools/client/MachineToolsEntry
 */

import { useCallback, useState } from 'react'
import { Tooltip } from '@deepseek-ai/dsh-client-ui-primitives'
// Type-only: pulls the slot contract (owner props + the `t` standard seat).
import type { PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots'
// Type-only: pulls the global standard kit (`useSessions`) into the props type.
import type {} from '@deepseek-ai/dsh-client-runtime/client'
import { IconLedger } from './icons.js'
import { LedgerDialog } from './LedgerDialog.js'

/** Full props: the sidebar column state plus the framework-injected translate seat. */
export type MachineToolsEntryProps = PropsRuntime<'sidebar.footer.action'> & PropsLocale<'machine-tools'>

/**
 * Render the footer entry and its dialog.
 * @param props - sidebar column state and translate.
 * @returns the entry element tree.
 */
export function MachineToolsEntry({ wide, t, useSessions }: MachineToolsEntryProps): JSX.Element {
  const [open, setOpen] = useState(false)
  // The dialog's "this session" counter is real only if the host is told which
  // session is current; the footer seat is root-scoped, so the global hook is
  // the only place that fact exists.
  const sessionId = useSessions(state => state.current)
  // A stable identity: the dialog reloads whenever `open` or its close callback
  // changes, and an inline arrow would re-fetch the ledger on every parent
  // render while the dialog is open.
  const close = useCallback(() => { setOpen(false) }, [])
  const label = t('entry')
  const button = (
    <button
      type="button"
      className={wide ? 'mt-trigger' : 'mt-trigger rail'}
      aria-label={label}
      aria-expanded={open}
      onClick={() => { setOpen(true) }}
    >
      <IconLedger size={wide ? 16 : 18} />
      {wide && <span className="mt-trigger-label">{label}</span>}
    </button>
  )
  return (
    <>
      {wide ? button : <Tooltip label={label} delayMs={500}>{button}</Tooltip>}
      <LedgerDialog open={open} onClose={close} t={t} sessionId={sessionId} />
    </>
  )
}
