// In-memory AnkiConnect stand-in for unit tests. Implements just enough search syntax
// for the queries our code sends. Not used in the extension itself.

import type { AnkiAction, AnkiCardInfo, AnkiClient, ParamsOf, ResultOf } from './client';

export interface FakeCard extends AnkiCardInfo {
  noteMod: number;
}

export function makeCard(overrides: Partial<FakeCard> & { cardId: number }): FakeCard {
  return {
    note: overrides.cardId,
    deckName: 'Vocab',
    modelName: 'Basic JP',
    fields: {
      Word: { value: '食べる', order: 0 },
      Reading: { value: 'たべる', order: 1 },
      Meaning: { value: 'to eat', order: 2 },
    },
    type: 0,
    queue: 0,
    due: 1,
    interval: 0,
    mod: 100,
    noteMod: 100,
    ...overrides,
  };
}

export class FakeAnkiClient implements AnkiClient {
  cards: FakeCard[] = [];
  /** Anki's day number for "today". */
  today = 1000;
  /** Counts calls per action, to assert how much work a sync does. */
  calls: Record<string, number> = {};

  invoke<A extends AnkiAction>(action: A, ...params: ParamsOf<A>[]): Promise<ResultOf<A>> {
    this.calls[action] = (this.calls[action] ?? 0) + 1;
    return Promise.resolve(this.handle(action, params[0]) as ResultOf<A>);
  }

  async multi<A extends AnkiAction>(action: A, paramsList: ParamsOf<A>[]): Promise<ResultOf<A>[]> {
    this.calls.multi = (this.calls.multi ?? 0) + 1;
    return paramsList.map((p) => this.handle(action, p) as ResultOf<A>);
  }

  private handle(action: AnkiAction, params: unknown): unknown {
    const p = params as Record<string, unknown>;
    switch (action) {
      case 'version':
        return 6;
      case 'requestPermission':
        return { permission: 'granted', requireApikey: false, version: 6 };
      case 'deckNames':
        return [...new Set(this.cards.map((c) => c.deckName))];
      case 'modelNames':
        return [...new Set(this.cards.map((c) => c.modelName))];
      case 'modelFieldNames': {
        const card = this.cards.find((c) => c.modelName === p.modelName);
        return card ? Object.keys(card.fields) : [];
      }
      case 'findCards':
        return this.search(p.query as string).map((c) => c.cardId);
      case 'findNotes':
        return [...new Set(this.search(p.query as string).map((c) => c.note))];
      case 'cardsInfo':
        return (p.cards as number[]).map((id) => {
          // eslint-disable-next-line @typescript-eslint/no-unused-vars
          const { noteMod, ...info } = this.cards.find((c) => c.cardId === id)!;
          return structuredClone(info);
        });
      case 'notesInfo':
        return (p.notes as number[]).map((id) => {
          const c = this.cards.find((x) => x.note === id)!;
          return { noteId: id, modelName: c.modelName, fields: structuredClone(c.fields) };
        });
      case 'cardsModTime':
        return (p.cards as number[]).map((id) => ({
          cardId: id,
          mod: this.cards.find((c) => c.cardId === id)!.mod,
        }));
      case 'notesModTime':
        return (p.notes as number[]).map((id) => ({
          noteId: id,
          mod: this.cards.find((c) => c.note === id)!.noteMod,
        }));
    }
  }

  /** Supports: `"deck:X"` terms joined by OR, `"note:M"`, and `cid:N prop:due<=K`. */
  private search(query: string): FakeCard[] {
    const prop = /^cid:(\d+) prop:due<=(-?\d+)$/.exec(query);
    if (prop) {
      const [, id, max] = prop;
      return this.cards.filter(
        (c) => c.cardId === +id! && c.type === 2 && c.due - this.today <= +max!,
      );
    }
    const decks = [...query.matchAll(/"deck:((?:\\.|[^"\\])*)"/g)].map((m) =>
      m[1]!.replace(/\\(.)/g, '$1'),
    );
    const model = /"note:((?:\\.|[^"\\])*)"/.exec(query)?.[1]?.replace(/\\(.)/g, '$1');
    return this.cards.filter(
      (c) =>
        decks.some((d) => c.deckName === d || c.deckName.startsWith(`${d}::`)) &&
        (model === undefined || c.modelName === model),
    );
  }
}
