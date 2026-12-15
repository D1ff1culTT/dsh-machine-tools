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
import type { Context } from '@deepseek-ai/cordis';
import type { ContextFormed } from '@deepseek-ai/dsh-llm';
/**
 * This plugin's own message source.
 *
 * A V4 session admits a source only when `kind` is a non-empty string that is
 * not `'plugin'` — the retired V3 wrapper (`{ kind: 'plugin', plugin: … }`) is
 * rejected outright, and `createUserMessage` does not migrate at runtime. Every
 * producer therefore names itself, exactly as `plan-mode`, `user-approval`, and
 * `agent-instructions` do.
 */
type MachineToolsSource = {
    kind: 'machine-tools';
} & ContextFormed;
declare module '@deepseek-ai/dsh-llm' {
    interface MessageSourceMap {
        /** Install-detection reminders from this plugin. */
        'machine-tools': MachineToolsSource;
    }
}
/**
 * Observe successful shell calls and remind the model to declare what it
 * installed.
 * @param ctx - registrant context.
 */
export declare function observeInstalls(ctx: Context): void;
export {};
