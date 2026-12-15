/**
 * Install-command recognition, free of harness imports so it can be tested and
 * reasoned about on its own. {@link module:dsh-machine-tools/detect} owns the
 * observation wiring; this module owns only "does this command look like an
 * install?".
 *
 * @module dsh-machine-tools/detect-patterns
 */
/** Tool names whose arguments may carry a shell command. */
export declare const SHELL_TOOLS: ReadonlySet<string>;
/**
 * Extract a shell command from a tool call's arguments.
 * @param args - the tool's raw arguments.
 * @returns the command string, or undefined when the call carries none.
 */
export declare function commandOf(args: unknown): string | undefined;
/**
 * Whether a command looks like it installs or configures a tool.
 * @param command - the shell command, possibly a multi-line script.
 * @returns the matched installer line, or undefined.
 */
export declare function installHint(command: string): string | undefined;
