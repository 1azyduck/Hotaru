// AnkiConnect implementation of VocabSource, with incremental sync.
//
// Measured on a 1,500-card deck: `cardsInfo` for every card takes ~5 s (AnkiConnect renders
// each card's HTML, and Anki's UI freezes meanwhile), while `cardsModTime` for every card
// takes ~0.3 s. So each pull asks only for modification times, compares them with the cursor,
// and fetches full info only for cards that changed. The first sync is the only slow one.

import type { SourceEntry } from '@/shared/knowledge';
import type { PullProgress, PullResult, SourceCursor, VocabSource } from '../types';
import type { AnkiCardInfo, AnkiClient } from './client';
import { cardToEntry, decksQuery, type FieldMap } from './cards';
import { type DayAnchor, findDayAnchor } from './day-anchor';

export interface AnkiSourceConfig {
  decks: string[];
  /** Field mapping per note type (Anki "model") name. Unmapped note types are skipped. */
  fieldMaps: Record<string, FieldMap>;
}

interface AnkiCursor {
  /** Changes when decks or field mappings change; a mismatch forces a full pull. */
  configKey: string;
  /** cardId → [card mod time, note id] */
  cards: Record<number, [number, number]>;
  /** noteId → note mod time (note edits don't change card mod times). */
  notes: Record<number, number>;
  anchor: DayAnchor | null;
}

const CARDS_INFO_CHUNK = 100;

export function configKey(config: AnkiSourceConfig): string {
  const maps = Object.keys(config.fieldMaps)
    .sort()
    .map((model) => [model, config.fieldMaps[model]]);
  return JSON.stringify([[...config.decks].sort(), maps]);
}

function isAnkiCursor(c: unknown): c is AnkiCursor {
  return typeof c === 'object' && c !== null && 'configKey' in c && 'cards' in c;
}

export class AnkiSource implements VocabSource {
  readonly id = 'anki' as const;

  constructor(
    private readonly client: AnkiClient,
    private readonly config: AnkiSourceConfig,
  ) {}

  async pull(
    rawCursor: SourceCursor | null,
    onProgress?: (p: PullProgress) => void,
  ): Promise<PullResult> {
    const key = configKey(this.config);
    const previous = isAnkiCursor(rawCursor) && rawCursor.configKey === key ? rawCursor : null;
    const full = previous === null;

    const query = decksQuery(this.config.decks);
    // Promise.all runs both requests concurrently, like asyncio.gather.
    const [cardIds, noteIds] = await Promise.all([
      this.client.invoke('findCards', { query }),
      this.client.invoke('findNotes', { query }),
    ]);
    const [cardMods, noteMods] = await Promise.all([
      this.client.invoke('cardsModTime', { cards: cardIds }),
      this.client.invoke('notesModTime', { notes: noteIds }),
    ]);

    const notes: Record<number, number> = {};
    const changedNotes = new Set<number>();
    for (const { noteId, mod } of noteMods) {
      notes[noteId] = mod;
      if (previous?.notes[noteId] !== mod) changedNotes.add(noteId);
    }

    const toFetch: number[] = [];
    for (const { cardId, mod } of cardMods) {
      const before = previous?.cards[cardId];
      if (!before || before[0] !== mod || changedNotes.has(before[1])) toFetch.push(cardId);
    }

    const current = new Set(cardIds);
    const removedIds = previous
      ? Object.keys(previous.cards)
          .filter((id) => !current.has(Number(id)))
          .map((id) => `anki:${id}`)
      : [];

    const infos = await this.fetchCardsInfo(toFetch, onProgress);

    let anchor = previous?.anchor ?? null;
    if (!anchor) {
      const reviewCard = infos.find((c) => c.type === 2 && c.queue >= -1);
      if (reviewCard) anchor = await findDayAnchor(this.client, reviewCard);
    }

    const cards: Record<number, [number, number]> = {};
    for (const { cardId, mod } of cardMods) {
      cards[cardId] = [mod, previous?.cards[cardId]?.[1] ?? 0];
    }

    const upserts: SourceEntry[] = [];
    for (const info of infos) {
      cards[info.cardId] = [info.mod, info.note];
      const map = this.config.fieldMaps[info.modelName];
      const entry = map ? cardToEntry(info, map, anchor) : null;
      if (entry) upserts.push(entry);
      else removedIds.push(`anki:${info.cardId}`); // in case it was mapped before
    }

    const cursor: AnkiCursor = { configKey: key, cards, notes, anchor };
    return { upserts, removedIds, cursor, full };
  }

  private async fetchCardsInfo(
    ids: number[],
    onProgress?: (p: PullProgress) => void,
  ): Promise<AnkiCardInfo[]> {
    const out: AnkiCardInfo[] = [];
    // Small chunks keep each Anki freeze short and let us report progress.
    for (let i = 0; i < ids.length; i += CARDS_INFO_CHUNK) {
      const chunk = ids.slice(i, i + CARDS_INFO_CHUNK);
      out.push(...(await this.client.invoke('cardsInfo', { cards: chunk })));
      onProgress?.({ done: Math.min(i + CARDS_INFO_CHUNK, ids.length), total: ids.length });
    }
    return out;
  }
}
