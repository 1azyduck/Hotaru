// Options page, currently = first-run setup: connect → decks → fields → first sync.
// Later steps add display rules, ignore list and colours here.

import '@/ui/base.css';
import './style.css';
import { send } from '@/shared/messages';
import { type AnkiSettings, ankiSettings, syncState, type SyncState } from '@/shared/settings';
import { DEFAULT_ANKICONNECT_URL } from '@/sources/anki/client';
import type { FieldMap } from '@/sources/anki/cards';
import type { NoteTypeInfo } from '@/sources/anki/setup';
import { applyI18n } from '@/ui/apply-i18n';
import { byId, h } from '@/ui/dom';
import { errorText } from '@/ui/errors';
import { t, totalWords } from '@/ui/i18n';

applyI18n();

const apiKeyInput = byId<HTMLInputElement>('api-key');
const connectButton = byId<HTMLButtonElement>('connect');
const connectStatus = byId('connect-status');
const deckList = byId('deck-list');
const fieldMapsEl = byId('field-maps');

let existing: AnkiSettings | null = null;
let noteTypes: NoteTypeInfo[] = [];
/** Per note type, a function reading the current <select> choices (null = skip). */
let readMaps: Map<string, () => FieldMap | null> = new Map();

const apiKey = () => apiKeyInput.value.trim() || null;

function setStatus(el: HTMLElement, text: string, kind: 'ok' | 'error' | 'muted' = 'muted') {
  el.textContent = text;
  el.className = kind;
}

// ---- Step 1: connect ----------------------------------------------------------------------

async function onConnect() {
  connectButton.disabled = true;
  setStatus(connectStatus, t('setupConnecting'));
  try {
    const result = await send('setup/connect', { apiKey: apiKey() });
    if (!result.ok) {
      setStatus(connectStatus, errorText(result.kind), 'error');
      return;
    }
    setStatus(connectStatus, t('setupConnected', result.version), 'ok');
    renderDecks(await send('setup/decks', { apiKey: apiKey() }));
    byId('step-decks').hidden = false;
  } catch (e) {
    setStatus(connectStatus, errorText('unknown', String(e)), 'error');
  } finally {
    connectButton.disabled = false;
  }
}

// ---- Step 2: decks ------------------------------------------------------------------------

function renderDecks(decks: string[]) {
  const selected = new Set(existing?.decks ?? []);
  deckList.replaceChildren(
    ...decks
      .filter((d) => d !== 'Default' || selected.has(d))
      .map((deck) =>
        h(
          'label',
          {},
          h('input', { type: 'checkbox', value: deck, checked: selected.has(deck) }),
          ` ${deck}`,
        ),
      ),
  );
}

function selectedDecks(): string[] {
  return [...deckList.querySelectorAll<HTMLInputElement>('input:checked')].map((i) => i.value);
}

async function onDecksNext() {
  const decks = selectedDecks();
  const error = byId('decks-error');
  if (decks.length === 0) {
    setStatus(error, t('setupDecksNone'), 'error');
    return;
  }
  setStatus(error, t('setupLoading'));
  try {
    noteTypes = await send('setup/noteTypes', { apiKey: apiKey(), decks });
    error.textContent = '';
    renderFieldMaps();
    byId('step-fields').hidden = false;
  } catch (e) {
    setStatus(error, errorText('unknown', String(e)), 'error');
  }
}

// ---- Step 3: fields -----------------------------------------------------------------------

function fieldSelect(
  fields: string[],
  value: string | null,
  emptyLabel: string,
  sample: Record<string, string>,
): { row: (label: string) => HTMLElement; read: () => string | null } {
  const select = h(
    'select',
    {},
    h('option', { value: '' }, emptyLabel),
    ...fields.map((f) => h('option', { value: f, selected: f === value }, f)),
  );
  const preview = h('span', { className: 'sample' });
  const update = () => (preview.textContent = sample[select.value] ?? '');
  select.addEventListener('change', update);
  update();
  return {
    row: (label) => h('label', { className: 'field-row' }, h('span', {}, label), select, preview),
    read: () => select.value || null,
  };
}

function renderFieldMaps() {
  readMaps = new Map();
  if (noteTypes.length === 0) {
    fieldMapsEl.replaceChildren(h('p', { className: 'error' }, t('setupNoNoteTypes')));
    return;
  }
  fieldMapsEl.replaceChildren(
    ...noteTypes.map((nt) => {
      // Saved choice if this note type was configured before; otherwise the suggestion.
      const initial = existing ? (existing.fieldMaps[nt.modelName] ?? null) : nt.suggested;
      const word = fieldSelect(nt.fields, initial?.word ?? null, t('setupFieldSkip'), nt.sample);
      const reading = fieldSelect(
        nt.fields,
        initial?.reading ?? null,
        t('setupFieldNone'),
        nt.sample,
      );
      const meaning = fieldSelect(
        nt.fields,
        initial?.meaning ?? null,
        t('setupFieldNone'),
        nt.sample,
      );
      readMaps.set(nt.modelName, () => {
        const w = word.read();
        return w ? { word: w, reading: reading.read(), meaning: meaning.read() } : null;
      });
      return h(
        'fieldset',
        {},
        h('legend', {}, `${nt.modelName} · ${t('setupNoteCount', nt.noteCount)}`),
        word.row(t('setupFieldWord')),
        reading.row(t('setupFieldReading')),
        meaning.row(t('setupFieldMeaning')),
      );
    }),
  );
}

async function onSave() {
  const fieldMaps: Record<string, FieldMap> = {};
  for (const [model, read] of readMaps) {
    const map = read();
    if (map) fieldMaps[model] = map;
  }
  const error = byId('fields-error');
  if (Object.keys(fieldMaps).length === 0) {
    setStatus(error, t('setupNothingMapped'), 'error');
    return;
  }
  error.textContent = '';

  const settings: AnkiSettings = {
    url: existing?.url ?? DEFAULT_ANKICONNECT_URL,
    apiKey: apiKey(),
    decks: selectedDecks(),
    fieldMaps,
  };
  savedAt = Date.now();
  byId('step-sync').hidden = false;
  byId<HTMLButtonElement>('save').disabled = true;
  try {
    await send('setup/save', settings);
    existing = settings;
  } catch (e) {
    setStatus(byId('sync-status'), errorText('unknown', String(e)), 'error');
    byId<HTMLButtonElement>('save').disabled = false;
  }
}

// ---- Step 4: sync progress ----------------------------------------------------------------

let savedAt = 0;

async function renderSync(state: SyncState) {
  if (!savedAt) return;
  const progressEl = byId<HTMLProgressElement>('sync-progress');
  const status = byId('sync-status');
  if (state.running) {
    if (state.progress) {
      progressEl.max = state.progress.total;
      progressEl.value = state.progress.done;
    } else {
      progressEl.removeAttribute('value'); // indeterminate
    }
    setStatus(status, t('popupSyncing'));
    return;
  }
  byId<HTMLButtonElement>('save').disabled = false;
  if (state.lastError && state.lastError.at >= savedAt) {
    progressEl.hidden = true;
    setStatus(status, errorText(state.lastError.kind, state.lastError.message), 'error');
  } else if (state.lastSuccessAt && state.lastSuccessAt >= savedAt) {
    progressEl.max = 1;
    progressEl.value = 1;
    const counts = await send('store/counts', null);
    setStatus(status, t('setupSyncDone', totalWords(counts)), 'ok');
  }
}

// ---- Init ---------------------------------------------------------------------------------

async function init() {
  existing = await ankiSettings.getValue();
  if (existing?.apiKey) apiKeyInput.value = existing.apiKey;
  connectButton.addEventListener('click', () => void onConnect());
  byId('decks-next').addEventListener('click', () => void onDecksNext());
  byId('save').addEventListener('click', () => void onSave());
  // Called whenever the background writes a new sync state.
  syncState.watch((state) => void renderSync(state));
  // Returning users: connect straight away to show their current choices.
  if (existing) void onConnect();
}

void init();
