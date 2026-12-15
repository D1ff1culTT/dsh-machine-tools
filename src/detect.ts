/**
 * Install-command observation: when a session runs a command that installs a
 * package, the model is reminded to record it in the ledger.
 *
 * This is a nudge, never an automatic declaration. Recognizing that a command
 * "installed something" is a heuristic, and a wrong automatic entry would
 * teach every later session a false fact; the model that ran the command owns
 * the truth. The observer therefore only injects one durable context line
 * after a successful install-shaped call, deduplicated per session so a long
 * build log cannot spam the transcript.
 *
 * @module dsh-machine-tools/detect
 */

import type { Context } from '@deepseek-ai/cordis'
import { createUserMessage } from '@deepseek-ai/dsh-llm'
import type { ContextFormed } from '@deepseek-ai/dsh-llm'
import { commandOf, installHint, SHELL_TOOLS } from './detect-patterns.js'
import { TOOL_NAME } from './names.js'

/**
 * This plugin's own message source.
 *
 * A V4 session admits a source only when `kind` is a non-empty string that is
 * not `'plugin'` — the retired V3 wrapper (`{ kind: 'plugin', plugin: … }`) is
 * rejected outright, and `createUserMessage` does not migrate at runtime. Every
 * producer therefore names itself, exactly as `plan-mode`, `user-approval`, and
 * `agent-instructions` do.
 */
type MachineToolsSource = { kind: 'machine-tools' } & ContextFormed

declare module '@deepseek-ai/dsh-llm' {
  interface MessageSourceMap {
    /** Install-detection reminders from this plugin. */
    'machine-tools': MachineToolsSource
  }
}

/** How many commands one session may be reminded about. */
const MAX_REMINDERS_PER_SESSION = 20

/** How many sessions the dedupe map keeps before evicting the oldest. */
const MAX_TRACKED_SESSIONS = 256

/**
 * Observe successful shell calls and remind the model to declare what it
 * installed.
 * @param ctx - registrant context.
 */
export function observeInstalls(ctx: Context): void {
  const reminded = new Map<string, Set<string>>()

  ctx.on('tools/result', (exec, result) => {
    if (result.isError) return
    if (!SHELL_TOOLS.has(exec.name)) return
    const agent = exec.agent
    if (agent === undefined) return
    const command = commandOf(exec.arguments)
    if (command === undefined) return
    const hint = installHint(command)
    if (hint === undefined) return

    const sessionId = agent.session.id
    let seen = reminded.get(sessionId)
    if (seen === undefined) {
      // A long-lived process sees many sessions; keep the map bounded. A
      // forgotten session simply loses its dedupe history, which at worst
      // repeats one reminder.
      if (reminded.size >= MAX_TRACKED_SESSIONS) {
        const oldest = reminded.keys().next()
        if (!oldest.done) reminded.delete(oldest.value)
      }
      seen = new Set<string>()
      reminded.set(sessionId, seen)
    }
    const key = hint.slice(0, 200)
    if (seen.has(key) || seen.size >= MAX_REMINDERS_PER_SESSION) return
    seen.add(key)

    try {
      agent.inject(createUserMessage({
        content: [{
          type: 'text',
          text: `The command \`${hint}\` appears to have installed or configured something. `
            + `If it did, record it with \`${TOOL_NAME}\` action "declare" (name, summary, install command or absolute path, version) `
            + 'so other sessions on this machine reuse it instead of installing it again. If the command only read or queried, ignore this.',
        }],
        source: { kind: 'machine-tools', form: 'notice', summary: `install detected: ${hint.slice(0, 80)}` },
      }))
    } catch (error) {
      // The agent may have been disposed between the result and this observer;
      // the reminder is advisory. Anything else (for example a source the
      // session format refuses) is a real defect, so surface it as a warning
      // instead of losing it: a swallowed error is how a rejected reminder
      // can go unnoticed for a whole release.
      ctx.logger.warn(error instanceof Error ? error : new Error(String(error)))
    }
  })
}
