import { describe, expect, it } from 'vitest';
import type { SourceEntry, SourceStatus } from '@/shared/knowledge';
import { mergeKnowledge } from './merge';

function entry(cardId: number, status: SourceStatus, interval = 0): SourceEntry {
  return {
    id: `anki:${cardId}`,
    source: 'anki',
    term: '金',
    reading: 'かね',
    meaning: 'money',
    status,
    interval,
    due: null,
    deck: 'Vocab',
    noteId: cardId,
    cardId,
  };
}

describe('mergeKnowledge', () => {
  it('returns null when nothing is known', () => {
    expect(mergeKnowledge('金', [], null)).toBeNull();
  });

  it('takes the best status across cards', () => {
    const k = mergeKnowledge(
      '金',
      [entry(1, 'new'), entry(2, 'mature', 40), entry(3, 'young')],
      null,
    );
    expect(k?.status).toBe('mature');
    expect(k?.source).toBe('anki');
    expect(k?.entries.map((e) => e.cardId)).toEqual([2, 3, 1]);
  });

  it('prefers the longer interval when statuses tie', () => {
    const k = mergeKnowledge('金', [entry(1, 'young', 3), entry(2, 'young', 10)], null);
    expect(k?.entries[0]?.cardId).toBe(2);
  });

  it('lets a manual "known" mark win over Anki', () => {
    const manual = { term: '金', mark: 'known' as const, createdAt: 1 };
    const k = mergeKnowledge('金', [entry(1, 'new')], manual);
    expect(k).toMatchObject({ status: 'known_manual', source: 'manual', manual });
    expect(k?.entries).toHaveLength(1);
  });

  it('lets a manual "ignored" mark win', () => {
    const k = mergeKnowledge('金', [entry(1, 'mature', 50)], {
      term: '金',
      mark: 'ignored',
      createdAt: 1,
    });
    expect(k?.status).toBe('ignored');
  });

  it('works with a manual mark only', () => {
    const k = mergeKnowledge('で', [], { term: 'で', mark: 'known', createdAt: 1 });
    expect(k).toMatchObject({ term: 'で', status: 'known_manual', entries: [] });
  });
});
