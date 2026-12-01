import 'fake-indexeddb/auto'; // in-memory IndexedDB for Node
import { beforeEach, describe, expect, it } from 'vitest';
import type { SourceEntry } from '@/shared/knowledge';
import { DB_VERSION, openHotaruDB } from './db';
import { KnowledgeStore } from './knowledge';

function entry(cardId: number, term: string, status: SourceEntry['status']): SourceEntry {
  return {
    id: `anki:${cardId}`,
    source: 'anki',
    term,
    reading: '',
    meaning: '',
    status,
    interval: 0,
    due: null,
    deck: 'Vocab',
    noteId: cardId,
    cardId,
  };
}

let store: KnowledgeStore;
let dbCounter = 0;

beforeEach(async () => {
  // A fresh database per test.
  store = new KnowledgeStore(await openHotaruDB(`test-${dbCounter++}`));
});

describe('KnowledgeStore', () => {
  it('opens at the latest schema version', async () => {
    const db = await openHotaruDB('version-check');
    expect(db.version).toBe(DB_VERSION);
    expect([...db.objectStoreNames].sort()).toEqual(['entries', 'manual', 'meta', 'outbox']);
  });

  it('applies changes and the cursor together', async () => {
    await store.applySourceChanges('anki', {
      upserts: [entry(1, '金', 'mature'), entry(2, '金', 'new'), entry(3, '水', 'young')],
      removedIds: [],
      cursor: { v: 1 },
      full: true,
    });
    expect(await store.getCursor('anki')).toEqual({ v: 1 });
    const found = await store.lookup(['金', '水', '火']);
    expect(found.get('金')?.status).toBe('mature');
    expect(found.get('金')?.entries).toHaveLength(2);
    expect(found.get('水')?.status).toBe('young');
    expect(found.has('火')).toBe(false);
  });

  it('applies incremental removals and updates', async () => {
    await store.applySourceChanges('anki', {
      upserts: [entry(1, '金', 'mature'), entry(3, '水', 'young')],
      removedIds: [],
      cursor: 1,
      full: true,
    });
    await store.applySourceChanges('anki', {
      upserts: [entry(3, '水', 'mature')],
      removedIds: ['anki:1'],
      cursor: 2,
      full: false,
    });
    const found = await store.lookup(['金', '水']);
    expect(found.has('金')).toBe(false);
    expect(found.get('水')?.status).toBe('mature');
  });

  it('replaces everything on a full pull', async () => {
    await store.applySourceChanges('anki', {
      upserts: [entry(1, '金', 'mature')],
      removedIds: [],
      cursor: 1,
      full: true,
    });
    await store.applySourceChanges('anki', {
      upserts: [entry(2, '水', 'new')],
      removedIds: [],
      cursor: 2,
      full: true,
    });
    expect([...(await store.lookup(['金', '水'])).keys()]).toEqual(['水']);
  });

  it('keeps manual marks across a full resync', async () => {
    await store.setManualMark('先生', 'known');
    await store.applySourceChanges('anki', {
      upserts: [entry(1, '金', 'new')],
      removedIds: [],
      cursor: 1,
      full: true,
    });
    await store.clearSource('anki');
    const found = await store.lookup(['先生', '金']);
    expect(found.get('先生')?.status).toBe('known_manual');
    expect(found.has('金')).toBe(false);
    expect(await store.getCursor('anki')).toBeNull();

    await store.removeManualMark('先生');
    expect((await store.lookup(['先生'])).size).toBe(0);
  });

  it('counts distinct terms by merged status', async () => {
    await store.applySourceChanges('anki', {
      upserts: [entry(1, '金', 'mature'), entry(2, '金', 'new'), entry(3, '水', 'young')],
      removedIds: [],
      cursor: 1,
      full: true,
    });
    await store.setManualMark('水', 'known');
    await store.setManualMark('先生', 'known');
    const counts = await store.statusCounts();
    expect(counts).toMatchObject({ mature: 1, young: 0, new: 0, known_manual: 2 });
  });
});
