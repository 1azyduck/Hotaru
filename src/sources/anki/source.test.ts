import { describe, expect, it } from 'vitest';
import { FakeAnkiClient, makeCard } from './fake-client';
import { AnkiSource, type AnkiSourceConfig } from './source';

const CONFIG: AnkiSourceConfig = {
  decks: ['Vocab'],
  fieldMaps: { 'Basic JP': { word: 'Word', reading: 'Reading', meaning: 'Meaning' } },
};

function setup() {
  const client = new FakeAnkiClient();
  client.cards = [
    makeCard({ cardId: 1, type: 2, queue: 2, interval: 30, due: client.today + 5 }),
    makeCard({ cardId: 2, fields: { Word: { value: '飲む', order: 0 } } }),
    makeCard({ cardId: 3, deckName: 'Other' }),
  ];
  return { client, source: new AnkiSource(client, CONFIG) };
}

describe('AnkiSource.pull', () => {
  it('does a full pull the first time', async () => {
    const { source } = setup();
    const result = await source.pull(null);
    expect(result.full).toBe(true);
    expect(result.upserts.map((e) => e.cardId).sort()).toEqual([1, 2]);
    expect(result.removedIds).toEqual([]);
    expect(result.upserts.find((e) => e.cardId === 1)?.due).not.toBeNull();
  });

  it('fetches nothing when nothing changed', async () => {
    const { client, source } = setup();
    const first = await source.pull(null);
    client.calls = {};
    const second = await source.pull(first.cursor);
    expect(second.full).toBe(false);
    expect(second.upserts).toEqual([]);
    expect(second.removedIds).toEqual([]);
    expect(client.calls.cardsInfo).toBeUndefined();
  });

  it('fetches only changed cards, edited notes and reports deletions', async () => {
    const { client, source } = setup();
    const first = await source.pull(null);

    client.cards[0]!.mod = 200; // reviewed
    client.cards[1]!.noteMod = 200; // note edited (card mod unchanged)
    client.cards[1]!.fields.Meaning = { value: 'to drink', order: 2 };
    client.cards.push(makeCard({ cardId: 4, fields: { Word: { value: '見る', order: 0 } } }));
    const second = await source.pull(first.cursor);
    expect(second.upserts.map((e) => e.cardId).sort()).toEqual([1, 2, 4]);
    expect(second.upserts.find((e) => e.cardId === 2)?.meaning).toBe('to drink');

    client.cards.splice(0, 1); // card 1 deleted
    const third = await source.pull(second.cursor);
    expect(third.removedIds).toEqual(['anki:1']);
    expect(third.upserts).toEqual([]);
  });

  it('does a full pull again when the configuration changes', async () => {
    const { client, source } = setup();
    const first = await source.pull(null);
    const other = new AnkiSource(client, { ...CONFIG, decks: ['Vocab', 'Other'] });
    const result = await other.pull(first.cursor);
    expect(result.full).toBe(true);
    expect(result.upserts.map((e) => e.cardId).sort()).toEqual([1, 2, 3]);
  });

  it('removes cards of unmapped note types', async () => {
    const { client } = setup();
    client.cards.push(makeCard({ cardId: 5, modelName: 'Kanji' }));
    const result = await new AnkiSource(client, CONFIG).pull(null);
    expect(result.upserts.map((e) => e.cardId)).not.toContain(5);
    expect(result.removedIds).toContain('anki:5');
  });

  it('reports progress', async () => {
    const { source } = setup();
    const seen: number[] = [];
    await source.pull(null, (p) => seen.push(p.done));
    expect(seen).toEqual([2]);
  });
});
