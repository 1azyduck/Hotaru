// User settings and small shared state, kept in browser.storage.local (on this device only).
// WXT's `storage.defineItem` gives a typed handle with get/set/watch, like a typed shelve entry.

import { storage } from '#imports';
import type { FieldMap } from '@/sources/anki/cards';
import type { PullProgress } from '@/sources/types';

export interface AnkiSettings {
  /** AnkiConnect address. Only the default port is covered by the extension's permissions. */
  url: string;
  /** Only needed if the user set `apiKey` in AnkiConnect's config. */
  apiKey: string | null;
  decks: string[];
  /** Field mapping per note type name. */
  fieldMaps: Record<string, FieldMap>;
}

/** null until first-run setup is completed. */
export const ankiSettings = storage.defineItem<AnkiSettings | null>('local:ankiSettings', {
  fallback: null,
  version: 1,
});

export type SyncErrorKind =
  | 'unreachable'
  | 'forbidden'
  | 'api_key'
  | 'anki_error'
  | 'bad_response'
  | 'not_configured'
  | 'unknown';

export interface SyncState {
  running: boolean;
  /** Set while fetching many cards (first sync). */
  progress: PullProgress | null;
  lastAttemptAt: number | null;
  /** Last time Anki was reached and the store updated (even if nothing changed). */
  lastSuccessAt: number | null;
  /** Error of the most recent attempt; cleared on success. */
  lastError: { kind: SyncErrorKind; message: string; at: number } | null;
}

export const INITIAL_SYNC_STATE: SyncState = {
  running: false,
  progress: null,
  lastAttemptAt: null,
  lastSuccessAt: null,
  lastError: null,
};

/** Written only by the background sync engine; UI pages read and watch it. */
export const syncState = storage.defineItem<SyncState>('local:syncState', {
  fallback: INITIAL_SYNC_STATE,
});
