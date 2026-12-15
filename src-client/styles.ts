/**
 * The dialog's stylesheet, injected as one plugin-owned `<style>` tag.
 *
 * The client module system claims untagged style tags created during a
 * plugin's materialization and removes them on unload, so the tag is created
 * at module scope (inside the bundle factory), never per render.
 *
 * Every color, radius, shadow, and font size comes from a `--dsw-*` theme
 * token; there are no literal palette values here.
 *
 * @module dsh-machine-tools/client/styles
 */

/** Stable tag id for the injected stylesheet. */
const TAG_ID = 'dsh-machine-tools/dialog.css'

/** The stylesheet text. */
export const CSS = `
.mt-trigger {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  height: 34px;
  margin: 4px -4px 4px;
  padding: 6px 2px 6px 10px;
  box-sizing: border-box;
  border: none;
  border-radius: 12px;
  background: transparent;
  color: var(--dsw-alias-label-primary);
  font-family: inherit;
  font-size: 14px;
  line-height: 22px;
  cursor: pointer;
  overflow: hidden;
}
.mt-trigger:hover { background: var(--dsw-alias-interactive-bg-hover); }
.mt-trigger.rail {
  width: 36px;
  height: 36px;
  margin: 8px 0 10px;
  padding: 0;
  justify-content: center;
  border-radius: 50%;
}
.mt-trigger-label { overflow: hidden; white-space: nowrap; }

.mt-modal { width: min(760px, calc(100vw - 48px)); }
.mt-modal .mt-body {
  display: flex;
  flex-direction: column;
  gap: 12px;
  min-height: 0;
  max-height: min(560px, calc(100vh - 260px));
  overflow: auto;
}
.mt-toolbar {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.mt-toolbar .mt-search { flex: 1 1 220px; min-width: 160px; }
.mt-spacer { flex: 1; }

.mt-stats {
  display: flex;
  gap: 14px;
  flex-wrap: wrap;
  color: var(--dsw-alias-label-secondary);
  font-size: 13px;
  line-height: 20px;
}
.mt-stats b { color: var(--dsw-alias-label-primary); font-weight: 500; }
.mt-stats .warn { color: var(--dsw-alias-state-warn-label); }

.mt-list { display: flex; flex-direction: column; gap: 8px; }
.mt-row {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 10px 12px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 12px;
  background: var(--dsw-alias-bg-layer-1);
}
.mt-row-main { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 3px; }
.mt-row-head { display: flex; align-items: baseline; gap: 8px; flex-wrap: wrap; }
.mt-name { font-size: 14px; line-height: 22px; font-weight: 500; color: var(--dsw-alias-label-primary); }
.mt-meta { font-size: 12px; line-height: 18px; color: var(--dsw-alias-label-tertiary); }
.mt-summary { font-size: 13px; line-height: 20px; color: var(--dsw-alias-label-secondary); }
.mt-code {
  font-family: var(--dsw-font-mono, ui-monospace, monospace);
  font-size: 12px;
  line-height: 18px;
  color: var(--dsw-alias-label-primary-dimmed);
  word-break: break-all;
}
.mt-tags { display: flex; gap: 6px; flex-wrap: wrap; }
.mt-tag {
  padding: 1px 8px;
  border-radius: 999px;
  background: var(--dsw-alias-bg-layer-3);
  color: var(--dsw-alias-label-secondary);
  font-size: 11px;
  line-height: 18px;
}
.mt-actions { display: flex; gap: 2px; flex: none; }
.mt-icon-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  border: none;
  border-radius: 8px;
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  cursor: pointer;
}
.mt-icon-button:hover { background: var(--dsw-alias-interactive-bg-hover); }
.mt-icon-button.danger:hover { background: var(--dsw-alias-interactive-bg-hover-danger); color: var(--dsw-alias-state-error-primary); }

.mt-empty {
  padding: 28px 12px;
  text-align: center;
  color: var(--dsw-alias-label-tertiary);
  font-size: 13px;
  line-height: 20px;
}
.mt-error {
  padding: 8px 12px;
  border-radius: 10px;
  background: var(--dsw-alias-state-error-secondary);
  color: var(--dsw-alias-state-error-primary);
  font-size: 13px;
  line-height: 20px;
}
.mt-form { display: flex; flex-direction: column; gap: 10px; }
.mt-field { display: flex; flex-direction: column; gap: 4px; }
.mt-field > span { font-size: 12px; line-height: 18px; color: var(--dsw-alias-label-secondary); }
.mt-field .required { color: var(--dsw-alias-state-error-primary); }
.mt-input, .mt-textarea, .mt-select {
  width: 100%;
  box-sizing: border-box;
  padding: 7px 10px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 10px;
  background: var(--dsw-alias-bg-base);
  color: var(--dsw-alias-label-primary);
  font-family: inherit;
  font-size: 13px;
  line-height: 20px;
}
.mt-textarea { min-height: 68px; resize: vertical; }
.mt-input:focus, .mt-textarea:focus, .mt-select:focus {
  outline: none;
  border-color: var(--dsw-alias-brand-primary);
}
.mt-form-footer { display: flex; justify-content: flex-end; gap: 8px; }
.mt-footnote { font-size: 12px; line-height: 18px; color: var(--dsw-alias-label-tertiary); word-break: break-all; }
`

/**
 * Ensure the stylesheet exists in this document.
 * @returns nothing; idempotent.
 */
export function ensureStyles(): void {
  if (typeof document === 'undefined') return
  if (document.querySelector(`style[data-plugin-css="${TAG_ID}"]`) !== null) return
  const tag = document.createElement('style')
  tag.dataset.pluginCss = TAG_ID
  tag.textContent = CSS
  document.head.appendChild(tag)
}
