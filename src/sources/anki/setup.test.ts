import { describe, expect, it } from 'vitest';
import { FakeAnkiClient, makeCard } from './fake-client';
import { connect, listNoteTypes, suggestFieldMap } from './setup';
import { AnkiConnectError, type AnkiClient } from './client';

describe('suggestFieldMap', () => {
  it('maps Kaishi-style fields', () => {
    expect(
      suggestFieldMap([
        'Word',
        'Word Reading',
        'Word Meaning',
        'Word Furigana',
        'Word Audio',
        'Sentence',
        'Sentence Meaning',
        'Notes',
      ]),
    ).toEqual({ word: 'Word', reading: 'Word Reading', meaning: 'Word Meaning' });
  });

  it('maps common alternative names', () => {
    expect(suggestFieldMap(['Expression', 'Kana', 'English', 'Sentence'])).toEqual({
      word: 'Expression',
      reading: 'Kana',
      meaning: 'English',
    });
  });

  it('falls back to the first field and nulls', () => {
    expect(suggestFieldMap(['Front', 'Back'])).toEqual({
      word: 'Front',
      reading: null,
      meaning: 'Back',
    });
    expect(suggestFieldMap(['Alpha', 'Beta'])).toEqual({
      word: 'Alpha',
      reading: null,
      meaning: null,
    });
  });
});

describe('listNoteTypes', () => {
  it('lists note types used in the chosen decks with a sample', async () => {
    const client = new FakeAnkiClient();
    client.cards = [
      makeCard({ cardId: 1 }),
      makeCard({ cardId: 2, deckName: 'Kanji', modelName: 'Kanji Card' }),
    ];
    const types = await listNoteTypes(client, ['Vocab']);
    expect(types).toHaveLength(1);
    expect(types[0]).toMatchObject({
      modelName: 'Basic JP',
      fields: ['Word', 'Reading', 'Meaning'],
      noteCount: 1,
      sample: { Word: '食べる', Reading: 'たべる', Meaning: 'to eat' },
      suggested: { word: 'Word', reading: 'Reading', meaning: 'Meaning' },
    });
  });
});

describe('connect', () => {
  const failing = (kind: AnkiConnectError['kind']): AnkiClient => ({
    invoke: () => Promise.reject(new AnkiConnectError(kind, 'x')),
    multi: () => Promise.reject(new AnkiConnectError(kind, 'x')),
  });

  it('succeeds against a working AnkiConnect', async () => {
    expect(await connect(new FakeAnkiClient())).toEqual({ ok: true, version: 6 });
  });

  it.each(['unreachable', 'forbidden', 'api_key'] as const)('reports %s', async (kind) => {
    expect(await connect(failing(kind))).toEqual({ ok: false, kind });
  });
});
