/**
 * The ledger's data model and its on-disk document.
 *
 * One file is the whole machine-wide registry: every session that installs or
 * configures a tool appends or updates one entry, and every other session
 * reads it before installing anything. The document is versioned so a future
 * field change can migrate instead of guessing.
 *
 * @module dsh-machine-tools/types
 */
/** What kind of thing was installed or configured. */
export declare const TOOL_KINDS: readonly ["cli", "library", "service", "config", "other"];
/** One declared tool kind. */
export type ToolKind = (typeof TOOL_KINDS)[number];
/** How a later session should obtain the tool again. */
export declare const TOOL_SOURCES: readonly ["manual", "session", "ui"];
/** Who declared the entry. */
export type ToolSource = (typeof TOOL_SOURCES)[number];
/** One declared tool: the unit of sharing between sessions. */
export interface ToolEntry {
    /** Stable machine key (lowercase slug); unique across the ledger. */
    id: string;
    /** Human-facing name, usually the executable or package name. */
    name: string;
    /** What kind of artifact this is. */
    kind: ToolKind;
    /** One-line statement of what the tool does, written for another session's model. */
    summary: string;
    /**
     * The exact command, path, or procedure that makes the tool usable again.
     * Optional: a tool already present at an absolute `path` needs no command.
     */
    install?: string;
    /** Version string observed at declaration time, when the tool reports one. */
    version?: string;
    /** Absolute executable or install location, when known. */
    path?: string;
    /** Free-form search terms (language, ecosystem, purpose). */
    tags: string[];
    /** Longer usage notes: flags, credentials, gotchas another session must know. */
    notes?: string;
    /** Declaring session id (`exec.agent.session.id`), absent for UI-authored entries. */
    sessionId?: string;
    /** Who wrote the entry. */
    source: ToolSource;
    /** Epoch milliseconds. */
    createdAt: number;
    /** Epoch milliseconds; moves on every update. */
    updatedAt: number;
    /** Epoch milliseconds of the last successful on-disk probe, when one ran. */
    verifiedAt?: number;
    /** Result of the last on-disk probe: absent means never probed. */
    available?: boolean;
}
/** The persisted document. */
export interface LedgerDocument {
    /** Document format version; a reader refuses an unknown major. */
    version: 1;
    /** Epoch milliseconds of the last write. */
    updatedAt: number;
    /** Entries keyed by {@link ToolEntry.id}. */
    entries: Record<string, ToolEntry>;
}
/** A fresh, empty ledger document. */
export declare function emptyDocument(): LedgerDocument;
/** Fields a caller supplies when declaring an entry. */
export interface ToolDraft {
    /** Preferred id; derived from `name` when absent. */
    id?: string;
    name: string;
    kind?: ToolKind;
    summary: string;
    install?: string;
    version?: string;
    path?: string;
    tags?: string[];
    notes?: string;
}
/** Fields a caller may change on an existing entry; omitted fields keep their value. */
export interface ToolPatch {
    name?: string;
    kind?: ToolKind;
    summary?: string;
    install?: string | null;
    version?: string | null;
    path?: string | null;
    tags?: string[];
    notes?: string | null;
}
/** Ledger-wide counters shown in the sidebar dialog header. */
export interface LedgerStats {
    /** Number of entries. */
    total: number;
    /** Entries declared by the current session, when a session was supplied. */
    mine: number;
    /** Entries whose last probe failed. */
    unavailable: number;
    /** Entries never probed. */
    unverified: number;
}
