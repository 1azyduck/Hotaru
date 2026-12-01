// Precedence rule for a term's final status:
//   1. A manual mark always wins ("ignored" → ignored, "known" → known_manual), because it is
//      an explicit decision by the user. Anki data is still attached for display.
//   2. Otherwise, the best status among the term's cards (several cards or decks can share
//      a term): mature > young > learning > new > suspended. "Best" because a word you know
//      well from one card doesn't need attention just because another card for it is new.

import type { ManualMark, SourceEntry, SourceStatus, WordKnowledge } from '@/shared/knowledge';

const RANK: Record<SourceStatus, number> = {
  mature: 5,
  young: 4,
  learning: 3,
  new: 2,
  suspended: 1,
};

/** Returns null when there is nothing known about the term. */
export function mergeKnowledge(
  term: string,
  entries: readonly SourceEntry[],
  manual: ManualMark | null,
): WordKnowledge | null {
  if (entries.length === 0 && !manual) return null;
  const sorted = [...entries].sort(
    (a, b) => RANK[b.status] - RANK[a.status] || b.interval - a.interval,
  );

  if (manual) {
    return {
      term,
      status: manual.mark === 'ignored' ? 'ignored' : 'known_manual',
      source: 'manual',
      entries: sorted,
      manual,
    };
  }
  const best = sorted[0]!;
  return { term, status: best.status, source: best.source, entries: sorted, manual: null };
}
