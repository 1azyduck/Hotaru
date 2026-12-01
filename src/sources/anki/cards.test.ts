import { describe, expect, it } from 'vitest';
import { cardDueMs, cardStatus, cardToEntry, deckQuery, decksQuery, type FieldMap } from './cards';
import { localDayToEpochMs } from './day-anchor';
import { makeCard } from './fake-client';

const MAP: FieldMap = { word: 'Word', reading: 'Reading', meaning: 'Meaning' };

describe('cardStatus', () => {
  it.each([
    [{ type: 0, queue: 0, interval: 0 }, 'new'],
    [{ type: 1, queue: 1, interval: 0 }, 'learning'],
    [{ type: 3, queue: 1, interval: 5 }, 'learning'],
    [{ type: 2, queue: 2, interval: 20 }, 'young'],
    [{ type: 2, queue: 2, interval: 21 }, 'mature'],
    [{ type: 2, queue: -1, interval: 200 }, 'suspended'],
    [{ type: 2, queue: -2, interval: 30 }, 'mature'], // buried keeps its real status
  ])('%j → %s', (card, expected) => {
    expect(cardStatus(card)).toBe(expected);
  });
});

describe('cardDueMs', () => {
  const anchor = { ankiDay: 1000, localDay: 20_000 };
  it('returns null for new cards', () => {
    expect(cardDueMs({ type: 0, due: 5 }, anchor)).toBeNull();
  });
  it('converts intraday learning timestamps (seconds)', () => {
    expect(cardDueMs({ type: 1, due: 1_800_000_000 }, anchor)).toBe(1_800_000_000_000);
  });
  it('converts review day numbers with the anchor', () => {
    expect(cardDueMs({ type: 2, due: 1003 }, anchor)).toBe(localDayToEpochMs(20_003));
  });
  it('returns null for review cards without an anchor', () => {
    expect(cardDueMs({ type: 2, due: 1003 }, null)).toBeNull();
  });
});

describe('cardToEntry', () => {
  it('maps fields and scheduling', () => {
    const entry = cardToEntry(
      makeCard({ cardId: 7, note: 70, type: 2, queue: 2, interval: 30, due: 1001 }),
      MAP,
      { ankiDay: 1000, localDay: 20_000 },
    );
    expect(entry).toEqual({
      id: 'anki:7',
      source: 'anki',
      term: '食べる',
      reading: 'たべる',
      meaning: 'to eat',
      status: 'mature',
      interval: 30,
      due: localDayToEpochMs(20_001),
      deck: 'Vocab',
      noteId: 70,
      cardId: 7,
    });
  });

  it('strips HTML and takes the reading from furigana', () => {
    const card = makeCard({
      cardId: 1,
      fields: {
        Word: { value: '<b>評価</b>', order: 0 },
        Reading: { value: '評[ひょう] 価[か]', order: 1 },
        Meaning: { value: 'evaluation,&nbsp;appraisal<br>', order: 2 },
      },
    });
    expect(cardToEntry(card, MAP, null)).toMatchObject({
      term: '評価',
      reading: 'ひょうか',
      meaning: 'evaluation, appraisal',
    });
  });

  it('handles furigana in the word field when no reading field is mapped', () => {
    const card = makeCard({ cardId: 1, fields: { Word: { value: '食[た]べる', order: 0 } } });
    expect(cardToEntry(card, { word: 'Word', reading: null, meaning: null }, null)).toMatchObject({
      term: '食べる',
      reading: 'たべる',
      meaning: '',
    });
  });

  it('uses the term as reading for kana-only words', () => {
    const card = makeCard({ cardId: 1, fields: { Word: { value: 'これ', order: 0 } } });
    expect(cardToEntry(card, { word: 'Word', reading: null, meaning: null }, null)?.reading).toBe(
      'これ',
    );
  });

  it('skips cards without Japanese in the word field', () => {
    const card = makeCard({ cardId: 1, fields: { Word: { value: 'Welcome!<br>', order: 0 } } });
    expect(cardToEntry(card, MAP, null)).toBeNull();
  });

  it('skips cards whose mapped field is missing', () => {
    expect(cardToEntry(makeCard({ cardId: 1 }), { ...MAP, word: 'Nope' }, null)).toBeNull();
  });
});

describe('deckQuery', () => {
  it('quotes and escapes', () => {
    expect(deckQuery('Kaishi 1.5k')).toBe('"deck:Kaishi 1.5k"');
    expect(deckQuery('JLPT N5 (with "Examples")')).toBe('"deck:JLPT N5 (with \\"Examples\\")"');
    expect(deckQuery('a_b*c')).toBe('"deck:a\\_b\\*c"');
  });
  it('joins several decks with OR', () => {
    expect(decksQuery(['A', 'B'])).toBe('"deck:A" OR "deck:B"');
    expect(() => decksQuery([])).toThrow();
  });
});
