// The contract every vocabulary source (AnkiConnect today; CSV import or other SRS later)
// implements. The sync engine only talks to this interface.

import type { SourceEntry, SourceId } from '@/shared/knowledge';

/**
 * Opaque, JSON-serializable sync position owned by the source. The store saves it in the same
 * transaction as the entries, so data and cursor never disagree.
 */
export type SourceCursor = unknown;

export interface PullResult {
  /** Entries to insert or replace. */
  upserts: SourceEntry[];
  /** Entry ids to delete (cards removed from Anki, or no longer mapped). */
  removedIds: string[];
  cursor: SourceCursor;
  /** True if everything was re-read (first sync or configuration change). */
  full: boolean;
}

export interface PullProgress {
  done: number;
  total: number;
}

export interface VocabSource {
  readonly id: SourceId;
  /** Fetches changes since `cursor` (null = from scratch). */
  pull(cursor: SourceCursor | null, onProgress?: (p: PullProgress) => void): Promise<PullResult>;
}
