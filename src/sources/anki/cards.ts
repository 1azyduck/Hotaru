// Converting raw AnkiConnect cards into normalized SourceEntry objects.

import type { SourceEntry, SourceStatus } from '@/shared/knowledge';
import { containsJapanese, isKanaOnly } from '@/nlp/script';
import type { AnkiCardInfo } from './client';
import { type DayAnchor, dayNumberToEpochMs } from './day-anchor';
import { hasFurigana, htmlToText, parseFurigana } from './text';

/** Anki's own definition of a mature card. */
export const MATURE_INTERVAL_DAYS = 21;

/** Which fields of a note type hold the word, reading and meaning. Chosen by the user. */
export interface FieldMap {
  word: string;
  reading: string | null;
  meaning: string | null;
}

export function cardStatus(card: Pick<AnkiCardInfo, 'type' | 'queue' | 'interval'>): SourceStatus {
  if (card.queue === -1) return 'suspended';
  switch (card.type) {
    case 0:
      return 'new';
    case 1: // learning
    case 3: // relearning
      return 'learning';
    default:
      return card.interval >= MATURE_INTERVAL_DAYS ? 'mature' : 'young';
  }
}

/** Above this, `due` is a Unix timestamp in seconds rather than a day number. */
const EPOCH_SECONDS_THRESHOLD = 1_000_000_000;

/** Next review time in epoch ms, or null if not scheduled / not computable. */
export function cardDueMs(
  card: Pick<AnkiCardInfo, 'type' | 'due'>,
  anchor: DayAnchor | null,
): number | null {
  if (card.type === 0) return null; // new cards: `due` is a queue position
  if (card.due > EPOCH_SECONDS_THRESHOLD) return card.due * 1000; // intraday learning
  return anchor ? dayNumberToEpochMs(card.due, anchor) : null;
}

function fieldValue(card: AnkiCardInfo, field: string | null): string {
  if (!field) return '';
  return card.fields[field]?.value ?? '';
}

/** Returns null when the card can't produce a usable Japanese term. */
export function cardToEntry(
  card: AnkiCardInfo,
  fieldMap: FieldMap,
  anchor: DayAnchor | null,
): SourceEntry | null {
  const rawWord = htmlToText(fieldValue(card, fieldMap.word));
  const word = parseFurigana(rawWord);
  const term = word.text;
  if (!term || !containsJapanese(term)) return null;

  let reading = '';
  const rawReading = htmlToText(fieldValue(card, fieldMap.reading));
  if (rawReading) {
    reading = hasFurigana(rawReading) ? parseFurigana(rawReading).reading : rawReading;
  } else if (hasFurigana(rawWord)) {
    reading = word.reading;
  } else if (isKanaOnly(term)) {
    reading = term;
  }

  const status = cardStatus(card);
  return {
    id: `anki:${card.cardId}`,
    source: 'anki',
    term,
    reading,
    meaning: htmlToText(fieldValue(card, fieldMap.meaning)),
    status,
    interval: Math.max(0, card.interval),
    due: cardDueMs(card, anchor),
    deck: card.deckName,
    noteId: card.note,
    cardId: card.cardId,
  };
}

/** Anki search for a deck (and its subdecks). Escapes Anki's special characters. */
export function deckQuery(deckName: string): string {
  const escaped = deckName.replace(/[\\"*_]/g, (c) => `\\${c}`);
  return `"deck:${escaped}"`;
}

export function decksQuery(deckNames: readonly string[]): string {
  if (deckNames.length === 0) throw new Error('No decks selected');
  return deckNames.map(deckQuery).join(' OR ');
}
