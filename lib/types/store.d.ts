/**
 * The ledger store: one JSON document, atomic replacement, cross-process
 * writer lock, and a synchronous in-memory snapshot for prompt assembly.
 *
 * Reads for model/tool/UI answers always come from disk (another process may
 * have written since the last read). The prompt section needs a synchronous
 * answer, so it reads a cached snapshot that a file watcher refreshes; local
 * mutations refresh it immediately, which keeps the same process consistent
 * without waiting for a watcher tick.
 *
 * @module dsh-machine-tools/store
 */
import type { LedgerDocument, ToolEntry } from './types.js';
/** What a mutation returns: the committed document and the entry it touched. */
export interface LedgerWriteResult {
    document: LedgerDocument;
    entry: ToolEntry;
}
/** A ledger read with the entries in stable display order. */
export interface LedgerSnapshot {
    document: LedgerDocument;
    /** Entries sorted by `updatedAt` descending, then id. */
    entries: ToolEntry[];
}
/**
 * Parse a ledger document, tolerating absence and refusing corruption.
 * @param text - raw file content.
 * @returns the parsed document, or an empty one when the text is blank.
 * @throws {Error} when the JSON is malformed or its version is unsupported.
 */
export declare function parseDocument(text: string): LedgerDocument;
/** Sort entries for display: most recently touched first, id as the tie-break. */
export declare function sortEntries(entries: Iterable<ToolEntry>): ToolEntry[];
/**
 * The file-backed ledger. One instance per plugin fiber; every mutation goes
 * through {@link mutate} so the lock, the commit, and the cache stay in step.
 */
export declare class LedgerStore {
    private snapshot;
    private loaded;
    private stopped;
    private readonly onExternalChange;
    private readonly file;
    /**
     * @param file - absolute ledger path.
     */
    constructor(file: string);
    /** Absolute ledger path (shown in the UI and the prompt header). */
    get path(): string;
    /** Start the watcher and load the initial snapshot. */
    start(): Promise<void>;
    /** Stop watching. Idempotent. */
    stop(): void;
    /** The cached document used by synchronous callers (prompt assembly). */
    cached(): LedgerDocument;
    /** Whether {@link start} has completed at least one read. */
    get ready(): boolean;
    /**
     * Read the document from disk. A missing file is an empty ledger; a corrupt
     * file is reported, never silently replaced.
     * @returns the current document.
     */
    read(): Promise<LedgerDocument>;
    /**
     * Read the document plus its entries in display order.
     * @returns the current snapshot.
     */
    list(): Promise<LedgerSnapshot>;
    /**
     * Run one read-modify-write cycle under the cross-process lock, then commit
     * atomically and refresh the cache.
     * @param operation - receives the current document; returns the next document.
     * @returns the committed document.
     */
    private mutate;
    /**
     * Insert or replace one entry unconditionally.
     *
     * This is the raw replace primitive (seeding and tests); the tool and the UI
     * use {@link create} and {@link update}, which keep their read-check-commit
     * inside one lock.
     *
     * @param entry - the complete entry to persist.
     * @returns the committed document and the stored entry.
     */
    put(entry: ToolEntry): Promise<LedgerWriteResult>;
    /**
     * Remove one entry.
     * @param id - entry key.
     * @returns the removed entry, or undefined when the id was absent.
     */
    remove(id: string): Promise<ToolEntry | undefined>;
    /**
     * Replace every entry whose id is listed, in one commit.
     *
     * The raw bulk-replace primitive (seeding and tests). Verification uses
     * {@link applyAvailability}, which merges only the probed fields instead of
     * writing back a snapshot read before the probes ran.
     *
     * @param entries - complete replacement entries.
     * @returns the committed document.
     */
    putMany(entries: readonly ToolEntry[]): Promise<LedgerDocument>;
    /**
     * Insert one entry only when its id is still free.
     *
     * The existence check and the commit happen inside the same lock: a plain
     * read-then-put in the caller would let two sessions declaring the same tool
     * both pass the check and the later write would silently replace the first.
     *
     * @param entry - the complete entry to persist.
     * @returns whether it was inserted, plus the committed document.
     */
    create(entry: ToolEntry): Promise<{
        created: boolean;
        document: LedgerDocument;
    }>;
    /**
     * Patch one existing entry under the lock.
     * @param id - entry key.
     * @param change - receives the current entry and returns the next one.
     * @returns the patched entry, or undefined when the id is absent.
     */
    update(id: string, change: (entry: ToolEntry) => ToolEntry): Promise<{
        entry: ToolEntry | undefined;
        document: LedgerDocument;
    }>;
    /**
     * Apply availability results to the entries that still exist.
     *
     * A verification pass reads the whole ledger and then commits; by commit time
     * an entry may have been deleted or re-declared. Writing the whole snapshot
     * back would resurrect a deleted entry, so only the probed fields are merged
     * onto whatever the file holds now.
     *
     * @param results - per-id availability findings.
     * @returns the committed document.
     */
    applyAvailability(results: readonly {
        id: string;
        available: boolean;
        verifiedAt: number;
    }[]): Promise<LedgerDocument>;
    /** Re-read the file into the cache, swallowing a transient read failure. */
    private refresh;
    /** Exposed for tests: whether the backing file exists. */
    exists(): Promise<boolean>;
}
