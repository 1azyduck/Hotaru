// Typed messages between UI pages / content scripts and the background script.
//
// Browser extension parts run in separate JS contexts (like separate processes) and talk by
// passing JSON-like messages. `Protocol` lists every message with its request and response
// types; `send` and `listen` enforce them, so both sides agree at compile time.

import type { ConnectResult, NoteTypeInfo } from '@/sources/anki/setup';
import type { StatusCounts } from './knowledge';
import type { AnkiSettings, SyncState } from './settings';

export interface Protocol {
  /** Run a sync. Non-forced runs may be skipped if one ran recently. */
  'sync/run': { req: { force: boolean }; res: SyncState };
  'store/counts': { req: null; res: StatusCounts };
  /** Setup: check AnkiConnect and ask for permission (may show a dialog in Anki). */
  'setup/connect': { req: { apiKey: string | null }; res: ConnectResult };
  'setup/decks': { req: { apiKey: string | null }; res: string[] };
  'setup/noteTypes': { req: { apiKey: string | null; decks: string[] }; res: NoteTypeInfo[] };
  /** Saves settings and starts a full sync in the background (watch `syncState`). */
  'setup/save': { req: AnkiSettings; res: null };
}

export type MessageType = keyof Protocol;
type Req<K extends MessageType> = Protocol[K]['req'];
type Res<K extends MessageType> = Protocol[K]['res'];

interface Envelope {
  hotaru: true;
  type: MessageType;
  payload: unknown;
}

type Reply = { ok: true; value: unknown } | { ok: false; error: { kind: string; message: string } };

/** An error thrown in the background, re-thrown on the sending side. */
export class RemoteError extends Error {
  constructor(
    readonly kind: string,
    message: string,
  ) {
    super(message);
    this.name = 'RemoteError';
  }
}

export async function send<K extends MessageType>(type: K, payload: Req<K>): Promise<Res<K>> {
  const envelope: Envelope = { hotaru: true, type, payload };
  const reply = (await browser.runtime.sendMessage(envelope)) as Reply | undefined;
  if (!reply) throw new RemoteError('no_reply', `No handler replied to ${type}`);
  if (!reply.ok) throw new RemoteError(reply.error.kind, reply.error.message);
  return reply.value as Res<K>;
}

export type Handlers = { [K in MessageType]: (payload: Req<K>) => Promise<Res<K>> };

function isEnvelope(msg: unknown): msg is Envelope {
  return typeof msg === 'object' && msg !== null && (msg as Envelope).hotaru === true;
}

/** Registers handlers in the background. Must be called synchronously at startup. */
export function listen(handlers: Handlers): void {
  browser.runtime.onMessage.addListener((msg: unknown, _sender, sendResponse) => {
    if (!isEnvelope(msg) || !(msg.type in handlers)) return false;
    const handler = handlers[msg.type] as (payload: unknown) => Promise<unknown>;
    handler(msg.payload).then(
      (value) => sendResponse({ ok: true, value } satisfies Reply),
      (e: unknown) => {
        const kind = e instanceof Error && 'kind' in e ? String(e.kind) : 'unknown';
        const message = e instanceof Error ? e.message : String(e);
        sendResponse({ ok: false, error: { kind, message } } satisfies Reply);
      },
    );
    // Returning true tells the browser we'll call sendResponse asynchronously.
    return true;
  });
}
