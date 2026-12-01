// Core data types shared by sources, store, sync and UI. Kept dependency-free.

/** Learning status coming from an SRS source. */
export type SourceStatus = 'new' | 'learning' | 'young' | 'mature' | 'suspended';

/** Status after merging source data with manual marks. */
export type WordStatus = SourceStatus | 'known_manual' | 'ignored';

export const WORD_STATUSES: readonly WordStatus[] = [
  'new',
  'learning',
  'young',
  'mature',
  'suspended',
  'known_manual',
  'ignored',
];

export type SourceId = 'anki';

/** One card from a source, normalized. Many entries can share a term (several cards/decks). */
export interface SourceEntry {
  /** Unique across sources: `${source}:${cardId}`. */
  id: string;
  source: SourceId;
  /** Written form, e.g. 食べる. */
  term: string;
  /** Kana reading, e.g. たべる. Empty if unknown. */
  reading: string;
  meaning: string;
  status: SourceStatus;
  /** Days. 0 for new/learning cards. */
  interval: number;
  /** Next review as epoch milliseconds, or null (new cards, or unknown). */
  due: number | null;
  deck: string;
  noteId: number;
  cardId: number;
}

/** "I know this" / "ignore" marks made in Hotaru. Stored apart from source data. */
export interface ManualMark {
  term: string;
  mark: 'known' | 'ignored';
  createdAt: number;
}

/** What the rest of the extension sees for a term: merged status plus the raw entries. */
export interface WordKnowledge {
  term: string;
  status: WordStatus;
  source: SourceId | 'manual';
  /** Source entries for this term, best status first. */
  entries: SourceEntry[];
  manual: ManualMark | null;
}

export type StatusCounts = Record<WordStatus, number>;

export function emptyStatusCounts(): StatusCounts {
  return Object.fromEntries(WORD_STATUSES.map((s) => [s, 0])) as StatusCounts;
}
