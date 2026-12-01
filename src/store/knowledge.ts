// The knowledge store: the only code that reads/writes the database. Highlighting, the hover
// card and the score all read from here, never from Anki directly.

import type { IDBPDatabase } from 'idb';
import {
  emptyStatusCounts,
  type ManualMark,
  type SourceEntry,
  type SourceId,
  type StatusCounts,
  type WordKnowledge,
} from '@/shared/knowledge';
import type { HotaruDB } from './db';
import { mergeKnowledge } from './merge';

const cursorKey = (source: SourceId) => `cursor:${source}`;

export class KnowledgeStore {
  constructor(private readonly db: IDBPDatabase<HotaruDB>) {}

  async getCursor(source: SourceId): Promise<unknown> {
    return (await this.db.get('meta', cursorKey(source))) ?? null;
  }

  /**
   * Applies a source's changes and its new cursor in ONE transaction: either everything is
   * saved or nothing is, so a crash mid-sync can't leave entries and cursor out of step.
   */
  async applySourceChanges(
    source: SourceId,
    changes: { upserts: SourceEntry[]; removedIds: string[]; cursor: unknown; full: boolean },
  ): Promise<void> {
    const tx = this.db.transaction(['entries', 'meta'], 'readwrite');
    const entries = tx.objectStore('entries');
    if (changes.full) {
      // Full pull: drop everything this source had before.
      const oldKeys = await entries.index('source').getAllKeys(source);
      for (const key of oldKeys) void entries.delete(key);
    }
    // Queue all writes without awaiting each one: they run in order within the transaction,
    // and `tx.done` resolves when all have committed (or rejects if any failed).
    for (const id of changes.removedIds) void entries.delete(id);
    for (const entry of changes.upserts) void entries.put(entry);
    void tx.objectStore('meta').put(changes.cursor, cursorKey(source));
    await tx.done;
  }

  async clearSource(source: SourceId): Promise<void> {
    const tx = this.db.transaction(['entries', 'meta'], 'readwrite');
    const keys = await tx.objectStore('entries').index('source').getAllKeys(source);
    for (const key of keys) void tx.objectStore('entries').delete(key);
    void tx.objectStore('meta').delete(cursorKey(source));
    await tx.done;
  }

  /** Merged knowledge for each term that has any data. Missing terms are absent from the map. */
  async lookup(terms: Iterable<string>): Promise<Map<string, WordKnowledge>> {
    const unique = [...new Set(terms)];
    const tx = this.db.transaction(['entries', 'manual'], 'readonly');
    const index = tx.objectStore('entries').index('term');
    const manualStore = tx.objectStore('manual');
    const results = await Promise.all(
      unique.map(async (term) => {
        const [entries, manual] = await Promise.all([index.getAll(term), manualStore.get(term)]);
        return mergeKnowledge(term, entries, manual ?? null);
      }),
    );
    await tx.done;
    const map = new Map<string, WordKnowledge>();
    for (const k of results) if (k) map.set(k.term, k);
    return map;
  }

  async setManualMark(term: string, mark: ManualMark['mark'], now = Date.now()): Promise<void> {
    await this.db.put('manual', { term, mark, createdAt: now });
  }

  async removeManualMark(term: string): Promise<void> {
    await this.db.delete('manual', term);
  }

  /** Number of distinct terms per merged status. */
  async statusCounts(): Promise<StatusCounts> {
    const tx = this.db.transaction(['entries', 'manual'], 'readonly');
    const [entries, manuals] = await Promise.all([
      tx.objectStore('entries').getAll(),
      tx.objectStore('manual').getAll(),
    ]);
    await tx.done;

    const byTerm = new Map<string, SourceEntry[]>();
    for (const e of entries) {
      const list = byTerm.get(e.term);
      if (list) list.push(e);
      else byTerm.set(e.term, [e]);
    }
    const manualByTerm = new Map(manuals.map((m) => [m.term, m]));
    const terms = new Set([...byTerm.keys(), ...manualByTerm.keys()]);

    const counts = emptyStatusCounts();
    for (const term of terms) {
      const k = mergeKnowledge(term, byTerm.get(term) ?? [], manualByTerm.get(term) ?? null);
      if (k) counts[k.status]++;
    }
    return counts;
  }
}
