import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { AnkiConnectError, type AnkiClient } from '@/sources/anki/client';
import { FakeAnkiClient, makeCard } from '@/sources/anki/fake-client';
import { AnkiSource } from '@/sources/anki/source';
import { INITIAL_SYNC_STATE, type SyncState } from '@/shared/settings';
import { openHotaruDB } from '@/store/db';
import { KnowledgeStore } from '@/store/knowledge';
import { MIN_AUTO_SYNC_INTERVAL_MS, SyncEngine } from './engine';

let dbCounter = 0;

async function setup(client: AnkiClient | null) {
  const store = new KnowledgeStore(await openHotaruDB(`engine-${dbCounter++}`));
  let saved: SyncState = INITIAL_SYNC_STATE;
  const history: SyncState[] = [];
  let clock = 1_000_000;
  const engine = new SyncEngine({
    getSource: async () =>
      client
        ? new AnkiSource(client, {
            decks: ['Vocab'],
            fieldMaps: { 'Basic JP': { word: 'Word', reading: 'Reading', meaning: 'Meaning' } },
          })
        : null,
    getStore: async () => store,
    loadState: async () => saved,
    saveState: async (s) => {
      saved = s;
      history.push(s);
    },
    now: () => clock,
  });
  return {
    store,
    engine,
    history,
    advance: (ms: number) => (clock += ms),
  };
}

function fakeAnki() {
  const client = new FakeAnkiClient();
  client.cards = [makeCard({ cardId: 1 })];
  return client;
}

describe('SyncEngine', () => {
  it('syncs into the store and records success', async () => {
    const { engine, store, history } = await setup(fakeAnki());
    const state = await engine.run();
    expect(state).toMatchObject({ running: false, lastError: null, lastSuccessAt: 1_000_000 });
    expect(history[0]?.running).toBe(true);
    expect((await store.lookup(['食べる'])).get('食べる')?.status).toBe('new');
  });

  it('reports not_configured before setup', async () => {
    const { engine } = await setup(null);
    expect((await engine.run()).lastError?.kind).toBe('not_configured');
  });

  it('reports AnkiConnect errors and keeps existing data', async () => {
    const client = fakeAnki();
    const { engine, store, advance } = await setup(client);
    await engine.run();

    client.invoke = () => Promise.reject(new AnkiConnectError('unreachable', 'down'));
    advance(MIN_AUTO_SYNC_INTERVAL_MS);
    const state = await engine.run();
    expect(state.lastError?.kind).toBe('unreachable');
    expect(state.lastSuccessAt).toBe(1_000_000);
    expect((await store.lookup(['食べる'])).size).toBe(1);
  });

  it('skips automatic syncs that come too soon, unless forced', async () => {
    const client = fakeAnki();
    const { engine, advance } = await setup(client);
    await engine.run();
    client.calls = {};

    advance(1000);
    await engine.run();
    expect(client.calls.findCards).toBeUndefined();

    await engine.run({ force: true });
    expect(client.calls.findCards).toBe(1);
  });

  it('shares one run between concurrent callers', async () => {
    const client = fakeAnki();
    const { engine } = await setup(client);
    const [a, b] = await Promise.all([engine.run({ force: true }), engine.run({ force: true })]);
    expect(a).toBe(b);
    expect(client.calls.findCards).toBe(1);
  });
});
