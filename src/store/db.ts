// IndexedDB schema and migrations.
//
// IndexedDB is the browser's built-in key-value database: object stores (≈ tables) of JS
// objects, with indexes. We use the small `idb` wrapper, which turns its callback API into
// Promises.
//
// Migrations: the DB has an integer version. MIGRATIONS[i] upgrades version i → i+1, and the
// browser runs `upgrade` when we open with a higher version than the one on disk. To change
// the schema: APPEND a migration, never edit an old one.

import { type DBSchema, type IDBPDatabase, type IDBPTransaction, openDB } from 'idb';
import type { ManualMark, SourceEntry, SourceId } from '@/shared/knowledge';

export const DB_NAME = 'hotaru';

/** Placeholder for future writes to Anki (add card, grammar card). Empty in v1. */
export interface OutboxItem {
  id?: number;
  kind: string;
  payload: unknown;
  createdAt: number;
  attempts: number;
}

export interface HotaruDB extends DBSchema {
  entries: {
    key: string;
    value: SourceEntry;
    indexes: { term: string; source: SourceId };
  };
  manual: {
    key: string;
    value: ManualMark;
  };
  /** Small key-value records, e.g. `cursor:anki`. */
  meta: {
    key: string;
    value: unknown;
  };
  outbox: {
    key: number;
    value: OutboxItem;
  };
}

type StoreName = 'entries' | 'manual' | 'meta' | 'outbox';
type UpgradeTx = IDBPTransaction<HotaruDB, StoreName[], 'versionchange'>;
type Migration = (db: IDBPDatabase<HotaruDB>, tx: UpgradeTx) => void;

const MIGRATIONS: Migration[] = [
  // v0 → v1: initial schema
  (db) => {
    const entries = db.createObjectStore('entries', { keyPath: 'id' });
    entries.createIndex('term', 'term');
    entries.createIndex('source', 'source');
    db.createObjectStore('manual', { keyPath: 'term' });
    db.createObjectStore('meta');
    db.createObjectStore('outbox', { keyPath: 'id', autoIncrement: true });
  },
];

export const DB_VERSION = MIGRATIONS.length;

export function openHotaruDB(name = DB_NAME): Promise<IDBPDatabase<HotaruDB>> {
  return openDB<HotaruDB>(name, DB_VERSION, {
    upgrade(db, oldVersion, _newVersion, tx) {
      for (let v = oldVersion; v < MIGRATIONS.length; v++) MIGRATIONS[v]!(db, tx);
    },
  });
}
