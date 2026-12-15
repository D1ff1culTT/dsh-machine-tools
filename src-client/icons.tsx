/**
 * Local icon set for the ledger UI.
 *
 * These are deliberately NOT imported from
 * `@deepseek-ai/dsh-client-ui-primitives`. That package's icon exports are
 * renamed between harness releases (`IconListPenOutline16` in 0.1.0-rc.x,
 * `IconListPenOutlineMedium` in 0.2.x), and a name that is absent resolves to
 * `undefined` at runtime — React then throws "Element type is invalid" and the
 * sidebar entry silently never renders. Pinning to any one spelling would break
 * the plugin on the next harness upgrade, so the four glyphs this UI needs are
 * drawn here against `currentColor`.
 *
 * The primitives this bundle does use (Modal, Tooltip, Button, Pill, Input) are
 * stable across both releases and stay imported from the package.
 *
 * @module dsh-machine-tools/client/icons
 */

/** Props shared by every local glyph. */
export interface GlyphProps {
  /** Rendered box size in pixels. */
  size?: number
}

/**
 * Build one stroke glyph.
 * @param path - SVG path data drawn with the current text colour.
 * @param viewBox - source coordinate box for `path`.
 * @returns a React component rendering that glyph.
 */
function glyph(path: string, viewBox = '0 0 16 16') {
  return function Glyph({ size = 16 }: GlyphProps): JSX.Element {
    return (
      <svg
        width={size}
        height={size}
        viewBox={viewBox}
        fill="none"
        stroke="currentColor"
        strokeWidth={1.2}
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        focusable="false"
      >
        <path d={path} />
      </svg>
    )
  }
}

/** A list with a pen: the ledger entry's own mark. */
export const IconLedger = glyph('M2.5 3.5h7M2.5 7h5M2.5 10.5h3M11 8.5l2.5 2.5-2 2H9v-2.5z')

/** Checklist marks. */
export const IconChecklist = glyph('M2.5 4l1.5 1.5L6.5 3M2.5 11l1.5 1.5L6.5 10M9 4.5h4.5M9 11.5h4.5')

/** Close (x). */
export const IconClose = glyph('M4 4l8 8M12 4l-8 8')

/** Download into a tray. */
export const IconDownload = glyph('M8 2.5v7M5 7l3 3 3-3M3 12.5h10')

/** Pencil. */
export const IconEdit = glyph('M11 2.5l2.5 2.5-7 7H4v-2.5z')

/** Plus. */
export const IconPlus = glyph('M8 3.5v9M3.5 8h9')

/** Refresh: a circular arrow. */
export const IconRefresh = glyph('M13 8a5 5 0 1 1-1.6-3.7M13 2.5V5h-2.5')

/** Magnifier. */
export const IconSearch = glyph('M7.5 3a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9zM10.8 10.8L13.5 13.5')

/** Trash can. */
export const IconTrash = glyph('M3 4.5h10M6.5 4.5V3h3v1.5M4.5 4.5l.6 8h5.8l.6-8M6.5 7v3.5M9.5 7v3.5')
