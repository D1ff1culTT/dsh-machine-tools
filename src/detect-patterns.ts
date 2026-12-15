/**
 * Install-command recognition, free of harness imports so it can be tested and
 * reasoned about on its own. {@link module:dsh-machine-tools/detect} owns the
 * observation wiring; this module owns only "does this command look like an
 * install?".
 *
 * @module dsh-machine-tools/detect-patterns
 */

/** Tool names whose arguments may carry a shell command. */
export const SHELL_TOOLS: ReadonlySet<string> = new Set(['pwsh', 'bash', 'shell', 'terminal', 'run_command'])

/** Installer shapes worth a reminder. */
const INSTALL_PATTERNS: readonly RegExp[] = [
  /\b(?:npm|pnpm|yarn|bun)\s+(?:install|i|add)\s+(?:-g|--global)\b/i,
  /\b(?:npm|pnpm|yarn|bun)\s+(?:add|install)\s+(?:-D\s+)?(?:@[\w.-]+\/)?[\w.-]+/i,
  /\bpip(?:3)?\s+install\b/i,
  /\buv\s+(?:tool|pip)\s+install\b/i,
  /\b(?:conda|mamba)\s+install\b/i,
  /\bwinget\s+install\b/i,
  /\bchoco\s+install\b/i,
  /\bscoop\s+install\b/i,
  /\bcargo\s+install\b/i,
  /\bgo\s+install\b/i,
  /\bbrew\s+(?:install|tap)\b/i,
  /\bapt(?:-get)?\s+install\b/i,
  /\bdnf\s+install\b/i,
  /\bapk\s+add\b/i,
  /\bgit\s+clone\b/i,
  /\bdocker\s+pull\b/i,
  /\b(?:npx|pnpm\s+dlx|bunx)\s+[\w@/.-]+/i,
]

/** Commands whose leading verb is a read/test/build, never an install. */
const NON_INSTALL_LEAD = /^\s*(?:ls|cat|head|tail|less|grep|rg|find|which|where|type|echo|printf|npm\s+(?:test|run|ls|view|outdated)|pip\s+(?:list|show|freeze)|git\s+(?:status|log|diff|show))\b/i

/**
 * Extract a shell command from a tool call's arguments.
 * @param args - the tool's raw arguments.
 * @returns the command string, or undefined when the call carries none.
 */
export function commandOf(args: unknown): string | undefined {
  if (typeof args !== 'object' || args === null) return undefined
  const record = args as Record<string, unknown>
  for (const key of ['command', 'cmd', 'script', 'code']) {
    const value = record[key]
    if (typeof value === 'string' && value.trim() !== '') return value
  }
  return undefined
}

/**
 * Whether a command looks like it installs or configures a tool.
 * @param command - the shell command, possibly a multi-line script.
 * @returns the matched installer line, or undefined.
 */
export function installHint(command: string): string | undefined {
  for (const line of command.split(/\r?\n/)) {
    if (NON_INSTALL_LEAD.test(line)) continue
    for (const pattern of INSTALL_PATTERNS) {
      if (pattern.test(line)) return line.trim()
    }
  }
  return undefined
}
