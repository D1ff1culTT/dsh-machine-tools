/**
 * The ledger dialog: list, filter, declare/edit, delete, verify, export.
 *
 * One component owns the dialog's data flow. It loads on open (the host is the
 * source of truth, and another session may have written since the last open),
 * and every mutation replaces the whole view with the host's response — no
 * local merge, so the list can never drift from the file.
 *
 * @module dsh-machine-tools/client/LedgerDialog
 */

import { useCallback, useEffect, useMemo, useState } from 'react'
import { Button, Input, Modal, Pill } from '@deepseek-ai/dsh-client-ui-primitives'
import {
  IconChecklist, IconClose, IconDownload, IconEdit, IconPlus, IconRefresh, IconSearch, IconTrash,
} from './icons.js'
import {
  createEntry, deleteEntry, exportUrl, formOf, LedgerApiError, loadLedger, updateEntry, verifyEntries,
} from './api.js'
import type { EntryForm, LedgerView, ToolEntry } from './types.js'
import type { MachineToolsKey } from './locales.js'

/** The translate function the slot renderer hands a `locale`-declaring entry. */
export type Translate = (key: MachineToolsKey, params?: Record<string, string | number>) => string

/** Props the dialog receives from the sidebar entry. */
export interface LedgerDialogProps {
  /** Whether the dialog is showing. */
  open: boolean
  /** Close request from the mask, Escape, or the close button. */
  onClose: () => void
  /** Namespace-bound translate. */
  t: Translate
  /** The session the sidebar is showing, used for the "this session" counter. */
  sessionId?: string | undefined
}

/** Form submission state: which entry is being edited (undefined = new). */
interface EditorState {
  /** Entry under edit; absent for a new declaration. */
  entry?: ToolEntry
  /** Initial form values. */
  form: EntryForm
}

/** Field kinds rendered as a select. */
const KIND_OPTIONS = ['cli', 'library', 'service', 'config', 'other'] as const

/**
 * Render one entry row.
 * @param props.entry - the entry.
 * @param props.t - translate.
 * @param props.onEdit - open the editor for this entry.
 * @param props.onDelete - delete this entry.
 * @returns the row element.
 */
function EntryRow({ entry, t, onEdit, onDelete }: {
  entry: ToolEntry
  t: Translate
  onEdit: () => void
  onDelete: () => void
}): JSX.Element {
  const status = entry.available === undefined
    ? t('status.unknown')
    : entry.available ? t('status.present') : t('status.missing')
  const statusClass = entry.available === false ? 'warn' : ''
  const source = entry.source === 'ui' ? t('source.ui') : entry.source === 'session' ? t('source.session') : t('source.manual')
  return (
    <div className="mt-row">
      <div className="mt-row-main">
        <div className="mt-row-head">
          <span className="mt-name">{entry.name}</span>
          {entry.version !== undefined && <span className="mt-meta">v{entry.version}</span>}
          <span className="mt-meta">{entry.kind}</span>
          <span className={`mt-meta ${statusClass}`}>{status}</span>
          <span className="mt-meta">{source}</span>
        </div>
        <div className="mt-summary">{entry.summary}</div>
        {entry.install !== undefined && <div className="mt-code">{entry.install}</div>}
        {entry.path !== undefined && <div className="mt-code">{entry.path}</div>}
        {entry.tags.length > 0 && (
          <div className="mt-tags">
            {entry.tags.map(tag => <span className="mt-tag" key={tag}>{tag}</span>)}
          </div>
        )}
      </div>
      <div className="mt-actions">
        <button type="button" className="mt-icon-button" aria-label={t('edit')} title={t('edit')} onClick={onEdit}>
          <IconEdit size={14} />
        </button>
        <button type="button" className="mt-icon-button danger" aria-label={t('delete')} title={t('delete')} onClick={onDelete}>
          <IconTrash size={14} />
        </button>
      </div>
    </div>
  )
}

/**
 * Render the declaration/edit form.
 * @param props.state - the entry being edited, if any.
 * @param props.t - translate.
 * @param props.busy - whether a save is in flight.
 * @param props.error - the last failure, if any.
 * @param props.onCancel - return to the list.
 * @param props.onSubmit - submit the form values.
 * @returns the form element.
 */
function EntryFormView({ state, t, busy, error, onCancel, onSubmit }: {
  state: EditorState
  t: Translate
  busy: boolean
  error: string | undefined
  onCancel: () => void
  onSubmit: (form: EntryForm) => void
}): JSX.Element {
  const [form, setForm] = useState<EntryForm>(state.form)
  const set = (key: keyof EntryForm) => (value: string): void => { setForm(current => ({ ...current, [key]: value })) }
  return (
    <form
      className="mt-form"
      onSubmit={(event) => {
        event.preventDefault()
        onSubmit(form)
      }}
    >
      {error !== undefined && <div className="mt-error">{error}</div>}
      <label className="mt-field">
        <span>{t('field.name')} <b className="required">*</b></span>
        <input className="mt-input" value={form.name} onChange={e => set('name')(e.target.value)} placeholder={t('hint.name')} autoFocus />
      </label>
      <label className="mt-field">
        <span>{t('field.kind')}</span>
        <select className="mt-select" value={form.kind} onChange={e => set('kind')(e.target.value)}>
          {KIND_OPTIONS.map(kind => <option key={kind} value={kind}>{t(`kind.${kind}` as MachineToolsKey)}</option>)}
        </select>
      </label>
      <label className="mt-field">
        <span>{t('field.summary')} <b className="required">*</b></span>
        <textarea className="mt-textarea" value={form.summary} onChange={e => set('summary')(e.target.value)} placeholder={t('hint.summary')} />
      </label>
      <label className="mt-field">
        <span>{t('field.install')}</span>
        <input className="mt-input" value={form.install} onChange={e => set('install')(e.target.value)} placeholder={t('hint.install')} />
      </label>
      <div className="mt-form" style={{ flexDirection: 'row', gap: 10 }}>
        <label className="mt-field" style={{ flex: 1 }}>
          <span>{t('field.version')}</span>
          <input className="mt-input" value={form.version} onChange={e => set('version')(e.target.value)} />
        </label>
        <label className="mt-field" style={{ flex: 1 }}>
          <span>{t('field.tags')}</span>
          <input className="mt-input" value={form.tags} onChange={e => set('tags')(e.target.value)} placeholder={t('hint.tags')} />
        </label>
      </div>
      <label className="mt-field">
        <span>{t('field.path')}</span>
        <input className="mt-input" value={form.path} onChange={e => set('path')(e.target.value)} placeholder={t('hint.path')} />
      </label>
      <label className="mt-field">
        <span>{t('field.notes')}</span>
        <textarea className="mt-textarea" value={form.notes} onChange={e => set('notes')(e.target.value)} placeholder={t('hint.notes')} />
      </label>
      <div className="mt-form-footer">
        <Button variant="outline" size="sm" onClick={onCancel} disabled={busy}>{t('cancel')}</Button>
        <Button variant="primary" size="sm" type="submit" disabled={busy || form.name.trim() === '' || form.summary.trim() === ''}>
          {t('save')}
        </Button>
      </div>
    </form>
  )
}

/**
 * Render the ledger dialog.
 * @param props - visibility, close callback, and translate.
 * @returns the dialog tree (null while closed).
 */
export function LedgerDialog({ open, onClose, t, sessionId }: LedgerDialogProps): JSX.Element | null {
  const [view, setView] = useState<LedgerView | undefined>(undefined)
  const [loading, setLoading] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | undefined>(undefined)
  const [query, setQuery] = useState('')
  const [kind, setKind] = useState<string>('all')
  const [editor, setEditor] = useState<EditorState | undefined>(undefined)

  const describeError = useCallback((caught: unknown): string => {
    const message = caught instanceof LedgerApiError ? caught.message : caught instanceof Error ? caught.message : String(caught)
    return t('error.load', { message })
  }, [t])

  /** Load the host's current view; the only writer of `view`. */
  const refresh = useCallback(async (): Promise<void> => {
    setLoading(true)
    setError(undefined)
    try {
      setView(await loadLedger(sessionId))
    } catch (caught) {
      setError(describeError(caught))
    } finally {
      setLoading(false)
    }
  }, [describeError, sessionId])

  // Load on each open: another session may have declared tools since the last
  // time this dialog was visible.
  useEffect(() => {
    if (!open) return
    void refresh()
  }, [open, refresh])

  const entries = view?.entries ?? []
  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return entries.filter((entry) => {
      if (kind !== 'all' && entry.kind !== kind) return false
      if (needle === '') return true
      return [entry.id, entry.name, entry.summary, entry.install ?? '', entry.path ?? '', entry.tags.join(' ')]
        .join('\n').toLowerCase().includes(needle)
    })
  }, [entries, kind, query])

  const runMutation = useCallback(async (operation: () => Promise<LedgerView>): Promise<void> => {
    setBusy(true)
    setError(undefined)
    try {
      setView(await operation())
    } catch (caught) {
      setError(t('error.save', { message: caught instanceof Error ? caught.message : String(caught) }))
    } finally {
      setBusy(false)
    }
  }, [t])

  const submit = useCallback((form: EntryForm): void => {
    const body = {
      name: form.name,
      kind: form.kind,
      summary: form.summary,
      ...(form.install.trim() === '' ? {} : { install: form.install }),
      ...(form.version.trim() === '' ? {} : { version: form.version }),
      ...(form.path.trim() === '' ? {} : { path: form.path }),
      ...(form.notes.trim() === '' ? {} : { notes: form.notes }),
      tags: form.tags.split(',').map(tag => tag.trim()).filter(tag => tag !== ''),
    }
    const target = editor?.entry
    void runMutation(async () => {
      const next = target === undefined
        ? await createEntry(body, sessionId)
        : await updateEntry(target.id, body, sessionId)
      setEditor(undefined)
      return next
    })
  }, [editor, runMutation, sessionId])

  const remove = useCallback((entry: ToolEntry): void => {
    if (!window.confirm(t('confirm.delete', { name: entry.name }))) return
    void runMutation(() => deleteEntry(entry.id, sessionId))
  }, [runMutation, sessionId, t])

  const verify = useCallback((): void => {
    void runMutation(() => verifyEntries(sessionId))
  }, [runMutation, sessionId])

  const body = editor !== undefined
    ? (
      <EntryFormView
        key={editor.entry?.id ?? 'new'}
        state={editor}
        t={t}
        busy={busy}
        error={error}
        onCancel={() => { setEditor(undefined); setError(undefined) }}
        onSubmit={submit}
      />
    )
    : (
      <>
        <div className="mt-toolbar">
          <Input
            className="mt-search"
            icon={<IconSearch size={14} />}
            value={query}
            onChange={event => { setQuery(event.target.value) }}
            placeholder={t('search')}
            aria-label={t('search')}
          />
          <Button variant="outline" size="sm" icon={<IconRefresh size={14} />} onClick={() => { void refresh() }} disabled={loading || busy}>
            {t('refresh')}
          </Button>
          <Button variant="outline" size="sm" icon={<IconChecklist size={14} />} onClick={verify} disabled={busy || entries.length === 0}>
            {t('verify')}
          </Button>
          <Button variant="outline" size="sm" icon={<IconDownload size={14} />} onClick={() => { window.open(exportUrl(), '_blank', 'noopener') }} disabled={entries.length === 0}>
            {t('export')}
          </Button>
          <Button variant="primary" size="sm" icon={<IconPlus size={14} />} onClick={() => { setEditor({ form: formOf(undefined) }); setError(undefined) }}>
            {t('add')}
          </Button>
        </div>

        <div className="mt-toolbar">
          <Pill active={kind === 'all'} onClick={() => { setKind('all') }}>{t('kind.all')}</Pill>
          {KIND_OPTIONS.map(option => (
            <Pill key={option} active={kind === option} onClick={() => { setKind(option) }}>{t(`kind.${option}` as MachineToolsKey)}</Pill>
          ))}
        </div>

        {view !== undefined && (
          <div className="mt-stats">
            <span>{t('stats.total')} <b>{view.stats.total}</b></span>
            <span>{t('stats.mine')} <b>{view.stats.mine}</b></span>
            <span className={view.stats.unavailable > 0 ? 'warn' : ''}>{t('stats.unavailable')} <b>{view.stats.unavailable}</b></span>
            <span>{t('stats.unverified')} <b>{view.stats.unverified}</b></span>
          </div>
        )}

        {error !== undefined && <div className="mt-error">{error}</div>}

        <div className="mt-list">
          {filtered.length === 0
            ? <div className="mt-empty">{entries.length === 0 ? t('empty') : t('emptyFiltered')}</div>
            : filtered.map(entry => (
              <EntryRow
                key={entry.id}
                entry={entry}
                t={t}
                onEdit={() => { setEditor({ entry, form: formOf(entry) }); setError(undefined) }}
                onDelete={() => { remove(entry) }}
              />
            ))}
        </div>

        {view !== undefined && <div className="mt-footnote">{t('file', { file: view.file })}</div>}
      </>
    )

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editor === undefined ? t('title') : (editor.entry === undefined ? t('form.new') : t('form.edit', { name: editor.entry.name }))}
      closeLabel={t('close')}
      className="mt-modal"
    >
      <div className="mt-body">{body}</div>
    </Modal>
  )
}
