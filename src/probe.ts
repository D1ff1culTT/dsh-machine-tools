/**
 * On-disk probe for a declared tool: does the executable still exist?
 *
 * The ledger's whole point is that a later session trusts it instead of
 * re-installing. That trust needs one cheap, deterministic check — an
 * absolute path that exists, or an executable name found on `PATH` — and an
 * explicit "unknown" for everything the check cannot prove (a library, a
 * service, a shell function, a version-manager shim).
 *
 * @module dsh-machine-tools/probe
 */

import { access, constants } from 'node:fs/promises'
import { delimiter, isAbsolute, join, resolve } from 'node:path'

/** Executable suffixes Windows needs when a bare command name is probed. */
const WINDOWS_SUFFIXES = ['.exe', '.cmd', '.bat', '.ps1', '.com'] as const

/** Characters that make a string a shell expression rather than an executable name. */
const SHELL_EXPRESSION = /[\s|&;<>()$`"'*?=]/

/** The result of one probe. */
export interface ProbeResult {
  /** True when the target exists and is executable; false when it provably does not. */
  available: boolean
  /** The concrete path that satisfied or failed the probe, when one was derived. */
  resolved?: string
}

/**
 * Whether a bare name is a plausible executable token (no shell syntax).
 * @param value - candidate command or path.
 * @returns true when the value can be probed as one executable.
 */
export function isProbeableCommand(value: string): boolean {
  const trimmed = value.trim()
  if (trimmed === '' || SHELL_EXPRESSION.test(trimmed)) return false
  return true
}

/**
 * Check whether an absolute path exists and is executable.
 * @param path - absolute path.
 * @returns true when it exists (and is executable where the platform reports it).
 */
async function existsExecutable(path: string): Promise<boolean> {
  try {
    await access(path, constants.X_OK)
    return true
  } catch {
    return false
  }
}

/**
 * Probe one executable name against `PATH`.
 * @param command - bare executable name, with or without an extension.
 * @param env - environment carrying `PATH` and `PATHEXT`.
 * @returns the resolved path, or undefined when no candidate exists.
 */
async function findOnPath(command: string, env: NodeJS.ProcessEnv): Promise<string | undefined> {
  const pathValue = env.PATH ?? env.Path ?? ''
  const directories = pathValue.split(delimiter).filter(directory => directory !== '')
  const suffixes = process.platform === 'win32'
    ? (command.includes('.') ? [''] : WINDOWS_SUFFIXES)
    : ['']
  for (const directory of directories) {
    for (const suffix of suffixes) {
      const candidate = join(directory, `${command}${suffix}`)
      if (await existsExecutable(candidate)) return candidate
    }
  }
  return undefined
}

/**
 * Probe a declared entry's `path` (preferred) or `install` command.
 *
 * Only a single-token command is probed. A real install procedure
 * (`npm install -g foo`, `winget install ...`) says nothing about whether the
 * result is present, so it returns `undefined` — "unknown", not "missing".
 *
 * @param target - absolute path or bare executable name.
 * @param env - environment used for `PATH` lookup (defaults to `process.env`).
 * @returns the probe result, or undefined when the target cannot be probed.
 */
export async function probeExecutable(target: string | undefined, env: NodeJS.ProcessEnv = process.env): Promise<ProbeResult | undefined> {
  if (target === undefined) return undefined
  const trimmed = target.trim()
  if (trimmed === '') return undefined
  if (isAbsolute(trimmed)) {
    const absolute = resolve(trimmed)
    return { available: await existsExecutable(absolute), resolved: absolute }
  }
  if (!isProbeableCommand(trimmed)) return undefined
  const resolved = await findOnPath(trimmed, env)
  return resolved === undefined ? { available: false } : { available: true, resolved }
}
