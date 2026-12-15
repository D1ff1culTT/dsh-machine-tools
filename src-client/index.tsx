/**
 * Browser half of `dsh-machine-tools`.
 *
 * Registers one `sidebar.footer.action` entry (the seat ui-sidebar declares
 * beside Settings) and the `machine-tools` locale namespace it renders with.
 * The host owns the data; this bundle owns presentation only.
 *
 * @module dsh-machine-tools/client
 */

import type { Context } from '@deepseek-ai/cordis'
// Type-only: pulls the slot/locale contract this bundle augments.
import type {} from '@deepseek-ai/dsh-client-ui-slots'
// Type-only: pulls ui-sidebar's SlotMap merge, so PropsRuntime<'sidebar.footer.action'> resolves.
import type {} from '@deepseek-ai/dsh-client-ui-sidebar/client'
// Type-only: pulls `ctx.locale` into this program.
import type {} from '@deepseek-ai/dsh-client-locale/client'
import { MachineToolsEntry } from './MachineToolsEntry.js'
import { ensureStyles } from './styles.js'
import { en, zh } from './locales.js'
import type { MachineToolsKey } from './locales.js'

declare module '@deepseek-ai/dsh-client-ui-slots' {
  interface LocaleNamespaceMap {
    /** Machine tool ledger copy. */
    'machine-tools': MachineToolsKey
  }
}

/** Dictionary namespace owned by this plugin. */
const NS = 'machine-tools'

// The stylesheet is injected while the bundle factory runs (materialization),
// not from `apply`: the client module system claims the style tags a factory
// created at that moment and removes them when this plugin unloads. A tag
// created later in `apply` would be unowned and survive an unload.
ensureStyles()

/** The client services this plugin needs (cordis waits for them). */
export const inject = ['slots', 'locale']

/**
 * The client context as this bundle uses it: the real `ClientContext` narrowed
 * to the two services it declares. Components never see it — only the apply
 * body and the inject factory do.
 */
type MachineToolsClientContext = Context & {
  locale: {
    register(namespace: string, dicts: { zh: Record<string, string>; en: Record<string, string> }): () => void
    bind(namespace: string): (key: string, params?: Record<string, string | number>) => string
  }
}

/**
 * Register the dictionary and the sidebar entry.
 * @param ctx - client root context.
 */
export function apply(ctx: MachineToolsClientContext): void {
  ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'machine-tools: dictionaries')

  ctx.slots.inject('sidebar.footer.action', () => ctx.slots.register({
    name: 'sidebar.footer.action',
    id: NS,
    // Above Settings in the footer stack; the shell owns the ordering of the
    // stack itself, this only orders peers.
    order: 10,
    locale: NS,
  }, MachineToolsEntry))
}
