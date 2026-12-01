// Popup: sync status, word counts, "Sync now". Runs each time the popup opens.
// Later: comprehension score, global/per-site toggles.

import '@/ui/base.css';
import './style.css';
import type { StatusCounts, WordStatus } from '@/shared/knowledge';
import { send } from '@/shared/messages';
import { ankiSettings, syncState, type SyncState } from '@/shared/settings';
import { applyI18n } from '@/ui/apply-i18n';
import { byId, h } from '@/ui/dom';
import { errorText } from '@/ui/errors';
import { formatAgo, statusLabel, t } from '@/ui/i18n';

applyI18n();

const syncNowButton = byId<HTMLButtonElement>('sync-now');

function renderSync(state: SyncState) {
  const line = byId('sync-line');
  const errorEl = byId('sync-error');
  syncNowButton.disabled = state.running;

  if (state.running) {
    line.textContent = state.progress
      ? t('popupSyncingProgress', state.progress.done, state.progress.total)
      : t('popupSyncing');
    return;
  }

  const error = state.lastError;
  errorEl.hidden = !error;
  if (error) errorEl.textContent = errorText(error.kind, error.message);

  if (!state.lastSuccessAt) line.textContent = t('popupNeverSynced');
  else if (error) line.textContent = t('popupUsingSaved', formatAgo(state.lastSuccessAt));
  else line.textContent = t('popupLastSync', formatAgo(state.lastSuccessAt));
}

const SHOWN: WordStatus[] = ['mature', 'young', 'learning', 'new', 'known_manual', 'suspended'];

function renderCounts(counts: StatusCounts) {
  byId('counts').replaceChildren(
    ...SHOWN.filter((s) => counts[s] > 0 || s !== 'suspended').map((status) =>
      h(
        'tr',
        {},
        h('td', {}, h('span', { className: `dot dot-${status}` }), statusLabel(status)),
        h('td', { className: 'num' }, String(counts[status])),
      ),
    ),
  );
}

async function refreshCounts() {
  renderCounts(await send('store/counts', null));
}

async function init() {
  const settings = await ankiSettings.getValue();
  byId('not-configured').hidden = settings !== null;
  byId('configured').hidden = settings === null;

  const openSettings = () => {
    void browser.runtime.openOptionsPage();
    window.close();
  };
  byId('open-setup').addEventListener('click', openSettings);
  byId('settings').addEventListener('click', openSettings);
  if (!settings) return;

  renderSync(await syncState.getValue());
  void refreshCounts();

  syncState.watch((state) => {
    renderSync(state);
    if (!state.running) void refreshCounts();
  });
  syncNowButton.addEventListener('click', () => void send('sync/run', { force: true }));

  // Opening the popup is one of the sync triggers (skipped if one ran in the last minute).
  void send('sync/run', { force: false });
}

void init();
