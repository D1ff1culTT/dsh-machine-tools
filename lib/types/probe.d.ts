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
/** The result of one probe. */
export interface ProbeResult {
    /** True when the target exists and is executable; false when it provably does not. */
    available: boolean;
    /** The concrete path that satisfied or failed the probe, when one was derived. */
    resolved?: string;
}
/**
 * Whether a bare name is a plausible executable token (no shell syntax).
 * @param value - candidate command or path.
 * @returns true when the value can be probed as one executable.
 */
export declare function isProbeableCommand(value: string): boolean;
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
export declare function probeExecutable(target: string | undefined, env?: NodeJS.ProcessEnv): Promise<ProbeResult | undefined>;
