import { describe, expect, it } from 'vitest';
import { dayNumberToEpochMs, findDayAnchor, localDayToEpochMs, toLocalDay } from './day-anchor';
import { FakeAnkiClient, makeCard } from './fake-client';

describe('local day conversion', () => {
  it('round-trips to local midnight', () => {
    const d = new Date(2026, 11, 1, 15, 30); // 1 Dec 2026, 15:30 local
    const day = toLocalDay(d);
    expect(new Date(localDayToEpochMs(day))).toEqual(new Date(2026, 11, 1));
    expect(new Date(localDayToEpochMs(day + 31))).toEqual(new Date(2027, 0, 1));
  });

  it('maps Anki day numbers relative to the anchor', () => {
    const anchor = { ankiDay: 500, localDay: toLocalDay(new Date(2026, 11, 1)) };
    expect(new Date(dayNumberToEpochMs(510, anchor))).toEqual(new Date(2026, 11, 11));
    expect(new Date(dayNumberToEpochMs(499, anchor))).toEqual(new Date(2026, 10, 30));
  });
});

describe('findDayAnchor', () => {
  it.each([0, 1, 12, -3, 365, 40_000])('finds today when the card is due in %i days', async (n) => {
    const client = new FakeAnkiClient();
    client.today = 677 - n;
    client.cards = [makeCard({ cardId: 1, type: 2, queue: 2, due: 677 })];
    const now = new Date(2026, 11, 1);
    const anchor = await findDayAnchor(client, { cardId: 1, due: 677 }, now);
    expect(anchor).toEqual({ ankiDay: 677 - n, localDay: toLocalDay(now) });
    expect(client.calls.multi).toBeLessThanOrEqual(6);
  });

  it('rejects a card that is not a review card', async () => {
    const client = new FakeAnkiClient();
    client.cards = [makeCard({ cardId: 1, type: 0 })];
    await expect(findDayAnchor(client, { cardId: 1, due: 1 })).rejects.toThrow();
  });
});
