// The sync engine: pulls changes from the configured source into the knowledge store.
//
// Triggers (wired in background.ts): browser startup, an alarm every 2 minutes, opening the
// popup, and "Sync now". Each pull is incremental and cheap when nothing changed (two small
// requests), and a failed request to localhost returns instantly when Anki is closed.

import { AnkiConnectError } from '@/sources/anki/client';
import type { VocabSource } from '@/sources/types';
import type { SyncErrorKind, SyncState } from '@/shared/settings';
import type { KnowledgeStore } from '@/store/knowledge';

/** Non-forced syncs closer together than this are skipped (e.g. popup opened repeatedly). */
export const MIN_AUTO_SYNC_INTERVAL_MS = 60_000;

export interface SyncEngineDeps {
  /** Builds the source from current settings; null if setup isn't done. */
  getSource(): Promise<VocabSource | null>;
  getStore(): Promise<KnowledgeStore>;
  loadState(): Promise<SyncState>;
  saveState(state: SyncState): Promise<void>;
  now?(): number;
}

export class SyncEngine {
  private inFlight: Promise<SyncState> | null = null;
  private readonly now: () => number;

  constructor(private readonly deps: SyncEngineDeps) {
    this.now = deps.now ?? Date.now;
  }

  /** Concurrent calls share the same run instead of starting a second one. */
  run(options: { force?: boolean } = {}): Promise<SyncState> {
    // `??=` assigns only if null: the first caller starts the run, others get the same promise.
    this.inFlight ??= this.doRun(options.force ?? false).finally(() => {
      this.inFlight = null;
    });
    return this.inFlight;
  }

  private async doRun(force: boolean): Promise<SyncState> {
    const previous = await this.deps.loadState();
    const now = this.now();
    if (
      !force &&
      previous.lastAttemptAt !== null &&
      now - previous.lastAttemptAt < MIN_AUTO_SYNC_INTERVAL_MS
    ) {
      // `running: true` here would be stale (left by a killed background); never report it.
      return { ...previous, running: false, progress: null };
    }

    let state: SyncState = { ...previous, running: true, progress: null, lastAttemptAt: now };
    await this.deps.saveState(state);

    try {
      const source = await this.deps.getSource();
      if (!source) {
        state = this.failed(state, 'not_configured', 'Setup not completed');
      } else {
        const store = await this.deps.getStore();
        const cursor = await store.getCursor(source.id);
        const result = await source.pull(cursor, (progress) => {
          state = { ...state, progress };
          void this.deps.saveState(state);
        });
        await store.applySourceChanges(source.id, result);
        state = {
          ...state,
          running: false,
          progress: null,
          lastSuccessAt: this.now(),
          lastError: null,
        };
      }
    } catch (e) {
      const kind: SyncErrorKind = e instanceof AnkiConnectError ? e.kind : 'unknown';
      state = this.failed(state, kind, e instanceof Error ? e.message : String(e));
    }

    await this.deps.saveState(state);
    return state;
  }

  private failed(state: SyncState, kind: SyncErrorKind, message: string): SyncState {
    return {
      ...state,
      running: false,
      progress: null,
      lastError: { kind, message, at: this.now() },
    };
  }
}
