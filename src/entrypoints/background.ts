// The background script: the extension's long-lived "server" process.
// In MV3 it is event-driven: the browser can unload it when idle and wake it on events
// (alarms, messages, startup), re-running this file from the top. So: register every
// listener synchronously right here, and keep state in storage/IndexedDB, not in variables.

import { listen } from '@/shared/messages';
import { ankiSettings, syncState } from '@/shared/settings';
import { HttpAnkiClient } from '@/sources/anki/client';
import { connect, listNoteTypes } from '@/sources/anki/setup';
import { AnkiSource } from '@/sources/anki/source';
import { openHotaruDB } from '@/store/db';
import { KnowledgeStore } from '@/store/knowledge';
import { SyncEngine } from '@/sync/engine';

const SYNC_ALARM = 'hotaru-sync';
const SYNC_PERIOD_MINUTES = 2;

export default defineBackground(() => {
  // Opened lazily on first use, then reused while this background instance lives.
  let storePromise: Promise<KnowledgeStore> | null = null;
  const getStore = () => (storePromise ??= openHotaruDB().then((db) => new KnowledgeStore(db)));

  const engine = new SyncEngine({
    async getSource() {
      const settings = await ankiSettings.getValue();
      if (!settings || settings.decks.length === 0) return null;
      const client = new HttpAnkiClient({ url: settings.url, apiKey: settings.apiKey });
      return new AnkiSource(client, { decks: settings.decks, fieldMaps: settings.fieldMaps });
    },
    getStore,
    loadState: () => syncState.getValue(),
    saveState: (state) => syncState.setValue(state),
  });

  const setupClient = (apiKey: string | null) => new HttpAnkiClient({ apiKey });

  listen({
    'sync/run': ({ force }) => engine.run({ force }),
    'store/counts': async () => (await getStore()).statusCounts(),
    'setup/connect': ({ apiKey }) => connect(setupClient(apiKey)),
    'setup/decks': ({ apiKey }) => setupClient(apiKey).invoke('deckNames'),
    'setup/noteTypes': ({ apiKey, decks }) => listNoteTypes(setupClient(apiKey), decks),
    'setup/save': async (settings) => {
      await ankiSettings.setValue(settings);
      void engine.run({ force: true }); // don't wait: the page watches syncState for progress
      return null;
    },
  });

  browser.alarms.onAlarm.addListener((alarm) => {
    if (alarm.name === SYNC_ALARM) void engine.run();
  });

  browser.runtime.onStartup.addListener(() => {
    void engine.run();
  });

  browser.runtime.onInstalled.addListener(async ({ reason }) => {
    if (reason === 'install' && !(await ankiSettings.getValue())) {
      await browser.runtime.openOptionsPage();
    }
  });

  void ensureSyncAlarm();
});

/** Creates the periodic alarm once. Re-creating it on every wake-up would reset its timer. */
async function ensureSyncAlarm(): Promise<void> {
  if (!(await browser.alarms.get(SYNC_ALARM))) {
    await browser.alarms.create(SYNC_ALARM, { periodInMinutes: SYNC_PERIOD_MINUTES });
  }
}
