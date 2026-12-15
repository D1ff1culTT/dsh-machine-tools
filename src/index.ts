/**
 * `dsh-machine-tools` host plugin: the machine-wide tool ledger.
 *
 * Every session declares the tools it installed or configured; every session
 * reads that declaration before installing anything. Three surfaces share one
 * document:
 *
 * - a system-prompt section listing what the machine already has,
 * - the `machine_tools` tool for querying and writing entries,
 * - same-origin JSON routes consumed by the sidebar dialog.
 *
 * The ledger lives under the harness home, so it is shared by every profile
 * and session on the machine rather than being tied to one workspace.
 *
 * @module dsh-machine-tools
 */

import { isAbsolute, resolve } from 'node:path'
import z from '@deepseek-ai/schemastery'
import type { Context } from '@deepseek-ai/cordis'
// Type-only: pulls the system-prompt service's Context merge.
import type {} from '@deepseek-ai/dsh-system-prompt'
import { dshHomePath } from '@deepseek-ai/dsh-home-paths'
import { DEFAULT_MAX_CHARS, DEFAULT_MAX_ENTRIES, renderLedgerSection } from './prompt.js'
import { SECTION_NAME, ROUTE_PREFIX } from './names.js'
import { LedgerStore } from './store.js'
import { registerTool } from './tool.js'
import { observeInstalls } from './detect.js'
import { registerApi } from './api.js'

/** Loader diagnostics name. */
export const name = 'machine-tools'

/** Services required before the plugin can register its surfaces. */
export const inject = ['tools', 'systemPrompt']

/** Where the ledger lives when the config names no file. */
const DEFAULT_FILE = 'machine-tools/ledger.json'

/** Deployment choices for the ledger. */
export interface Config {
  /** Ledger file path; relative paths resolve under the harness home. */
  file?: string
  /** Whether the system-prompt section is contributed at all. */
  prompt: {
    /** Include the section. */
    enabled: boolean
    /** Entries listed before the rest collapse into a count. */
    maxEntries: number
    /** Character bound for the rendered list body. */
    maxChars: number
  }
  /** Whether successful install-shaped shell calls produce a declaration reminder. */
  detectInstalls: boolean
  /** Absolute HTTP route prefix for the sidebar dialog's API. */
  routePrefix: string
}

/** Schemastery validation for {@link Config}. */
export const Config: z<Config> = z.object({
  file: z.string().default(DEFAULT_FILE),
  prompt: z.object({
    enabled: z.boolean().default(true),
    maxEntries: z.natural().default(DEFAULT_MAX_ENTRIES),
    maxChars: z.natural().default(DEFAULT_MAX_CHARS),
  }).default({ enabled: true, maxEntries: DEFAULT_MAX_ENTRIES, maxChars: DEFAULT_MAX_CHARS }),
  detectInstalls: z.boolean().default(true),
  routePrefix: z.string().default(ROUTE_PREFIX),
})

/**
 * Resolve the configured file against the harness home.
 * @param file - absolute path or a home-relative path.
 * @returns the absolute ledger path.
 * @throws {Error} when the configured value is blank.
 */
function resolveLedgerFile(file: string): string {
  const trimmed = file.trim()
  if (trimmed === '') throw new Error('`file` must not be empty')
  // An absolute configured path is used as-is; only a relative one joins the
  // harness home. `dshHomePath` joins unconditionally, so an absolute Windows
  // path would become `.dsh\C:\...` if it were used for both cases.
  return isAbsolute(trimmed) ? resolve(trimmed) : dshHomePath(trimmed)
}

/**
 * Validate the HTTP route prefix.
 * @param prefix - configured prefix.
 * @returns the prefix with exactly one leading slash and no trailing slash.
 * @throws {Error} when the value cannot be a route path.
 */
function resolveRoutePrefix(prefix: string): string {
  const trimmed = prefix.trim().replace(/\/+$/, '')
  const normalized = trimmed.startsWith('/') ? trimmed : `/${trimmed}`
  if (normalized === '/' || normalized.includes('?') || normalized.includes('#')) {
    throw new Error(`routePrefix ${JSON.stringify(prefix)} is not a usable absolute path`)
  }
  return normalized
}

/**
 * Mount the ledger.
 * @param ctx - plugin context.
 * @param config - deployment choices.
 */
export function apply(ctx: Context, config: Config): void {
  const file = resolveLedgerFile(config.file ?? DEFAULT_FILE)
  const routePrefix = resolveRoutePrefix(config.routePrefix)
  const store = new LedgerStore(file)

  // The store's watcher and initial read are lifecycle-owned: disposal must
  // stop the poll, or a reloaded plugin leaves a second watcher on the file.
  ctx.effect(() => {
    void store.start().catch((error: unknown) => {
      ctx.logger.warn(error instanceof Error ? error : new Error(String(error)))
    })
    return () => { store.stop() }
  }, 'machine-tools: ledger watcher')

  registerTool(ctx, store)

  if (config.prompt.enabled) {
    ctx.effect(() => ctx.systemPrompt.section({
      name: SECTION_NAME,
      // Tool-guidance band: after the persona and environment sections, before
      // per-tool guidance that assumes the model already knows its options.
      order: 120,
      text: () => renderLedgerSection(store.cached(), {
        maxEntries: config.prompt.maxEntries,
        maxChars: config.prompt.maxChars,
      }),
    }), 'machine-tools: ledger section')
  }

  if (config.detectInstalls) observeInstalls(ctx)

  // The dialog's API needs the web server, which headless assemblies do not
  // compose. Nested injection keeps the host plugin mounted there while the
  // routes appear only in a Web assembly.
  ctx.inject(['webServer'], (webCtx) => {
    webCtx.effect(
      () => registerApi(webCtx, store, routePrefix),
      'machine-tools: ledger routes',
    )
  })
}
