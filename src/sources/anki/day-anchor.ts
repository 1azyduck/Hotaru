// Turning Anki's review "day numbers" into calendar dates.
//
// For review cards, `due` is "days since the collection was created", and AnkiConnect has no
// action returning that creation day. But Anki's search can tell us how many days from today
// a card is due (`prop:due<=N`). Taking one review card with known `due`, we search for the
// smallest N that matches. Then today's Anki day number = due − N. We save that as an anchor
// and derive later days from the calendar, so this costs a few requests once.
//
// Known approximation: Anki's day rolls over at 4am by default; we use local midnight.

import type { AnkiClient } from './client';

export interface DayAnchor {
  /** Anki's day number for the anchor date. */
  ankiDay: number;
  /** The anchor date as "local days since 1970-01-01". */
  localDay: number;
}

const MS_PER_DAY = 86_400_000;

/** Local calendar date → integer day count (DST-safe: uses the y/m/d, not the timestamp). */
export function toLocalDay(date: Date): number {
  return Math.round(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / MS_PER_DAY);
}

/** Integer day count → epoch ms of local midnight on that date. */
export function localDayToEpochMs(localDay: number): number {
  const utc = new Date(localDay * MS_PER_DAY);
  return new Date(utc.getUTCFullYear(), utc.getUTCMonth(), utc.getUTCDate()).getTime();
}

export function dayNumberToEpochMs(ankiDay: number, anchor: DayAnchor): number {
  return localDayToEpochMs(anchor.localDay + (ankiDay - anchor.ankiDay));
}

/** Range of relative days searched (about ±270 years; plenty). */
const SEARCH_LIMIT = 100_000;
/** Thresholds tested per request. Each round shrinks the range by this factor. */
const PROBES_PER_ROUND = 50;

/**
 * Finds the anchor using one review card (type 2) whose `due` day number is known.
 * Uses AnkiConnect `multi` so each round of probes is a single request (~4 rounds).
 */
export async function findDayAnchor(
  client: AnkiClient,
  card: { cardId: number; due: number },
  now: Date = new Date(),
): Promise<DayAnchor> {
  const matches = async (thresholds: number[]): Promise<boolean[]> => {
    const results = await client.multi(
      'findCards',
      thresholds.map((t) => ({ query: `cid:${card.cardId} prop:due<=${t}` })),
    );
    return results.map((ids) => ids.length > 0);
  };

  // Invariant: the answer (smallest matching threshold) lies in [lo, hi].
  let lo = -SEARCH_LIMIT;
  let hi = SEARCH_LIMIT;
  const [hiMatches] = await matches([hi]);
  if (!hiMatches) throw new Error(`Card ${card.cardId} is not a scheduled review card`);

  while (lo < hi) {
    const step = Math.max(1, Math.ceil((hi - lo) / PROBES_PER_ROUND));
    const thresholds: number[] = [];
    for (let t = lo; t < hi; t += step) thresholds.push(t);
    const found = await matches(thresholds);
    const first = found.indexOf(true);
    if (first === -1) {
      lo = thresholds[thresholds.length - 1]! + 1;
    } else {
      hi = thresholds[first]!;
      if (first > 0) lo = thresholds[first - 1]! + 1;
    }
  }

  const daysUntilDue = lo;
  return { ankiDay: card.due - daysUntilDue, localDay: toLocalDay(now) };
}
