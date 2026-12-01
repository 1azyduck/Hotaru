// Low-level AnkiConnect client: one typed function per AnkiConnect action.
// Docs: https://git.sr.ht/~foosoft/anki-connect
//
// TS note: `AnkiActions` is a type-level lookup table (action name → params/result types),
// similar to a C++ traits struct. `invoke('findCards', ...)` then gets the right parameter
// and return types at compile time, while at runtime it is one generic HTTP call.

export const DEFAULT_ANKICONNECT_URL = 'http://127.0.0.1:8765';
const API_VERSION = 6;

/** Raw card data as returned by `cardsInfo` (only the fields we use). */
export interface AnkiCardInfo {
  cardId: number;
  note: number;
  deckName: string;
  modelName: string;
  fields: Record<string, { value: string; order: number }>;
  /** 0 = new, 1 = learning, 2 = review, 3 = relearning */
  type: number;
  /** -3/-2 = buried, -1 = suspended, 0 = new, 1 = learning, 2 = review, 3 = day-learning */
  queue: number;
  /** Meaning depends on queue: position (new), epoch seconds (learning), day number (review). */
  due: number;
  /** Days for review cards; negative seconds for learning cards. */
  interval: number;
  mod: number;
}

export interface AnkiNoteInfo {
  noteId: number;
  modelName: string;
  fields: Record<string, { value: string; order: number }>;
}

export interface AnkiActions {
  version: { params: void; result: number };
  requestPermission: {
    params: void;
    result: { permission: 'granted' | 'denied'; requireApikey?: boolean; version?: number };
  };
  deckNames: { params: void; result: string[] };
  modelNames: { params: void; result: string[] };
  modelFieldNames: { params: { modelName: string }; result: string[] };
  findCards: { params: { query: string }; result: number[] };
  findNotes: { params: { query: string }; result: number[] };
  cardsInfo: { params: { cards: number[] }; result: AnkiCardInfo[] };
  notesInfo: { params: { notes: number[] }; result: AnkiNoteInfo[] };
  cardsModTime: { params: { cards: number[] }; result: { cardId: number; mod: number }[] };
  notesModTime: { params: { notes: number[] }; result: { noteId: number; mod: number }[] };
}

export type AnkiAction = keyof AnkiActions;
export type ParamsOf<A extends AnkiAction> = AnkiActions[A]['params'];
export type ResultOf<A extends AnkiAction> = AnkiActions[A]['result'];
/** Actions without params take no second argument: invoke('version'). */
type ParamsArg<A extends AnkiAction> = ParamsOf<A> extends void ? [] : [ParamsOf<A>];

/**
 * What went wrong, as a small closed set so the UI can show a specific fix for each.
 * - unreachable: Anki not running, AnkiConnect not installed, or wrong port.
 * - forbidden: AnkiConnect rejected our origin (webCorsOriginList).
 * - api_key: AnkiConnect has an API key configured and ours is missing/wrong.
 * - anki_error: AnkiConnect answered with an error (bad query, etc.).
 * - bad_response: something that isn't AnkiConnect answered, or answered garbage.
 */
export type AnkiErrorKind = 'unreachable' | 'forbidden' | 'api_key' | 'anki_error' | 'bad_response';

export class AnkiConnectError extends Error {
  constructor(
    readonly kind: AnkiErrorKind,
    message: string,
  ) {
    super(message);
    this.name = 'AnkiConnectError';
  }
}

/** The interface the rest of the code depends on, so tests can swap in a fake. */
export interface AnkiClient {
  invoke<A extends AnkiAction>(action: A, ...params: ParamsArg<A>): Promise<ResultOf<A>>;
  /** Runs the same action with many param sets in ONE request (AnkiConnect `multi`). */
  multi<A extends AnkiAction>(action: A, paramsList: ParamsOf<A>[]): Promise<ResultOf<A>[]>;
}

export interface HttpAnkiClientOptions {
  url?: string;
  apiKey?: string | null;
  timeoutMs?: number;
  /** Injected for tests; defaults to the global fetch. */
  fetchFn?: typeof fetch;
}

interface Envelope {
  result: unknown;
  error: string | null;
}

function isEnvelope(x: unknown): x is Envelope {
  return typeof x === 'object' && x !== null && 'result' in x && 'error' in x;
}

function errorFromMessage(message: string): AnkiConnectError {
  if (/api ?key/i.test(message)) return new AnkiConnectError('api_key', message);
  return new AnkiConnectError('anki_error', message);
}

export class HttpAnkiClient implements AnkiClient {
  private readonly url: string;
  private readonly apiKey: string | null;
  private readonly timeoutMs: number;
  private readonly fetchFn: typeof fetch;

  constructor(options: HttpAnkiClientOptions = {}) {
    this.url = options.url ?? DEFAULT_ANKICONNECT_URL;
    this.apiKey = options.apiKey ?? null;
    this.timeoutMs = options.timeoutMs ?? 30_000;
    // .bind: calling a detached `fetch` throws "Illegal invocation" in browsers.
    this.fetchFn = options.fetchFn ?? fetch.bind(globalThis);
  }

  async invoke<A extends AnkiAction>(action: A, ...params: ParamsArg<A>): Promise<ResultOf<A>> {
    return (await this.request(action, params[0])) as ResultOf<A>;
  }

  async multi<A extends AnkiAction>(action: A, paramsList: ParamsOf<A>[]): Promise<ResultOf<A>[]> {
    if (paramsList.length === 0) return [];
    const actions = paramsList.map((params) => ({ action, version: API_VERSION, params }));
    const results = await this.request('multi', { actions });
    if (!Array.isArray(results)) throw new AnkiConnectError('bad_response', 'multi: not an array');
    return results.map((r: unknown) => {
      if (!isEnvelope(r)) throw new AnkiConnectError('bad_response', 'multi: bad item');
      if (r.error) throw errorFromMessage(r.error);
      return r.result as ResultOf<A>;
    });
  }

  private async request(action: string, params: unknown): Promise<unknown> {
    const body: Record<string, unknown> = { action, version: API_VERSION };
    if (params !== undefined) body.params = params;
    if (this.apiKey) body.key = this.apiKey;

    let response: Response;
    try {
      // `await` suspends this function until the promise settles, like `await` in Python's
      // asyncio. The browser keeps running other events meanwhile (single-threaded loop).
      response = await this.fetchFn(this.url, {
        method: 'POST',
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(this.timeoutMs),
      });
    } catch (e) {
      // fetch only throws for network-level failures: connection refused, timeout, etc.
      throw new AnkiConnectError('unreachable', `Could not reach AnkiConnect: ${String(e)}`);
    }

    if (response.status === 403) {
      throw new AnkiConnectError('forbidden', 'AnkiConnect rejected this origin (HTTP 403)');
    }
    if (!response.ok) {
      throw new AnkiConnectError('bad_response', `Unexpected HTTP ${response.status}`);
    }

    let json: unknown;
    try {
      json = await response.json();
    } catch {
      throw new AnkiConnectError('bad_response', 'Response was not JSON');
    }
    if (!isEnvelope(json)) throw new AnkiConnectError('bad_response', 'Not an AnkiConnect reply');
    if (json.error) throw errorFromMessage(json.error);
    return json.result;
  }
}
