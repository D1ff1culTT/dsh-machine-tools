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
import z from '@deepseek-ai/schemastery';
import type { Context } from '@deepseek-ai/cordis';
/** Loader diagnostics name. */
export declare const name = "machine-tools";
/** Services required before the plugin can register its surfaces. */
export declare const inject: string[];
/** Deployment choices for the ledger. */
export interface Config {
    /** Ledger file path; relative paths resolve under the harness home. */
    file?: string;
    /** Whether the system-prompt section is contributed at all. */
    prompt: {
        /** Include the section. */
        enabled: boolean;
        /** Entries listed before the rest collapse into a count. */
        maxEntries: number;
        /** Character bound for the rendered list body. */
        maxChars: number;
    };
    /** Whether successful install-shaped shell calls produce a declaration reminder. */
    detectInstalls: boolean;
    /** Absolute HTTP route prefix for the sidebar dialog's API. */
    routePrefix: string;
}
/** Schemastery validation for {@link Config}. */
export declare const Config: z<Config>;
/**
 * Mount the ledger.
 * @param ctx - plugin context.
 * @param config - deployment choices.
 */
export declare function apply(ctx: Context, config: Config): void;
