// Queries used by the first-run setup: connection check, deck list, note types in the
// chosen decks with their fields, a sample note, and a suggested field mapping.

import { type AnkiClient, AnkiConnectError } from './client';
import { decksQuery, type FieldMap } from './cards';
import { htmlToText } from './text';

export type ConnectResult =
  | { ok: true; version: number }
  | { ok: false; kind: AnkiConnectError['kind'] | 'permission_denied' | 'old_version' };

export const MIN_ANKICONNECT_VERSION = 6;

export async function connect(client: AnkiClient): Promise<ConnectResult> {
  try {
    // requestPermission is the only action allowed from an untrusted origin. If our origin
    // isn't trusted yet, Anki shows an "allow this site?" dialog.
    const permission = await client.invoke('requestPermission');
    if (permission.permission !== 'granted') return { ok: false, kind: 'permission_denied' };
    const version = await client.invoke('version');
    if (version < MIN_ANKICONNECT_VERSION) return { ok: false, kind: 'old_version' };
    return { ok: true, version };
  } catch (e) {
    if (e instanceof AnkiConnectError) return { ok: false, kind: e.kind };
    throw e;
  }
}

export interface NoteTypeInfo {
  modelName: string;
  fields: string[];
  noteCount: number;
  /** Field values (plain text) of one example note, to help pick the right fields. */
  sample: Record<string, string>;
  suggested: FieldMap;
}

export async function listNoteTypes(client: AnkiClient, decks: string[]): Promise<NoteTypeInfo[]> {
  const deckFilter = `(${decksQuery(decks)})`;
  const models = await client.invoke('modelNames');
  const escape = (s: string) => s.replace(/[\\"*_]/g, (c) => `\\${c}`);
  const notesPerModel = await client.multi(
    'findNotes',
    models.map((m) => ({ query: `${deckFilter} "note:${escape(m)}"` })),
  );

  const used = models
    .map((modelName, i) => ({ modelName, noteIds: notesPerModel[i] ?? [] }))
    .filter((m) => m.noteIds.length > 0);
  if (used.length === 0) return [];

  const fieldLists = await client.multi(
    'modelFieldNames',
    used.map((m) => ({ modelName: m.modelName })),
  );
  // Sample the middle note: the first note of a deck is often an intro card.
  const sampleIds = used.map((m) => m.noteIds[Math.floor(m.noteIds.length / 2)]!);
  const samples = await client.invoke('notesInfo', { notes: sampleIds });

  return used.map((m, i) => {
    const fields = fieldLists[i] ?? [];
    const sampleFields = samples[i]?.fields ?? {};
    const sample = Object.fromEntries(
      fields.map((f) => [f, htmlToText(sampleFields[f]?.value ?? '').slice(0, 80)]),
    );
    return {
      modelName: m.modelName,
      fields,
      noteCount: m.noteIds.length,
      sample,
      suggested: suggestFieldMap(fields),
    };
  });
}

// Name heuristics only: a starting point the user confirms, not an assumption.
const WORD_HINTS = [
  /^(word|vocab|vocabulary|expression|term|kanji|front|単語|語彙)$/i,
  /word|vocab|expression/i,
];
const READING_HINTS = [
  /^(reading|kana|word reading|読み|よみ)$/i,
  /reading|kana|読み/i,
  /furigana/i,
];
const MEANING_HINTS = [
  /^(meaning|definition|english|glossary|gloss|back|意味)$/i,
  /meaning|definition|english|gloss/i,
];
const EXCLUDE = /sentence|example|audio|sound|picture|image|pitch|note|frequency|freq/i;

function pick(fields: string[], hints: RegExp[], taken: Set<string>): string | null {
  for (const hint of hints) {
    const match = fields.find((f) => !taken.has(f) && !EXCLUDE.test(f) && hint.test(f));
    if (match) return match;
  }
  return null;
}

export function suggestFieldMap(fields: string[]): FieldMap {
  const taken = new Set<string>();
  const word = pick(fields, WORD_HINTS, taken) ?? fields[0] ?? '';
  taken.add(word);
  const reading = pick(fields, READING_HINTS, taken);
  if (reading) taken.add(reading);
  const meaning = pick(fields, MEANING_HINTS, taken);
  return { word, reading, meaning };
}
