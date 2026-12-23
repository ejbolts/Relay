/**
 * Runs before the app: replaces its connection to the server with answers made in this page.
 * The app itself is the ordinary production build; nothing in it knows about the preview.
 */
import { Api } from './api';
import { session } from './auth';
import { installClock, movedHere, now } from './clock';
import type { Row } from './lib';
import { installStorage, stored, storageWorks } from './storage';

const APPLIED_KEY = 'relay-preview:opened';
const PHONE_KEY = 'relay-preview:phone';
const THEME_KEY = 'gym-logger-colour-mode';
/** The app's copies of its answers: see frontend/src/offlineStore.ts. */
const APP_DATABASE = 'gym-video-logger-cache';
const params = new URLSearchParams(window.location.search);
const realFetch = window.fetch.bind(window);
// Paths stay relative to this page even after the app changes its address.
const home = new URL('.', window.location.href);

const read = async (name: string): Promise<Row> => {
  const answer = await realFetch(new URL(`data/${name}`, home)).catch(() => null);
  if (answer?.ok) return JSON.parse(movedHere(await answer.text()));
  tell({ type: 'failed' });
  throw new Error(`The preview's ${name} did not load.`);
};

const api = new Api(read);

/** The page around the app, when there is one. */
const tell = (message: Row) => {
  if (window.parent !== window) window.parent.postMessage({ relayPreview: true, ...message }, '*');
};
const needsServer = (part: string) => tell({ type: 'needs-server', part });

/** The page around the app opens it as one of the sample members, once: signing out stays out, and
 * going back to an earlier address neither switches the account nor starts over again. */
function openAs() {
  const as = params.get('as');
  const nonce = params.get('t');
  if (!as || !nonce || Number(nonce) <= Number(stored.get(APPLIED_KEY) ?? 0)) return null;
  stored.set(APPLIED_KEY, nonce);
  return as;
}

/** Drops everything this preview and the app keep in the browser, but not the shell's choices. */
function forget() {
  for (const key of stored.keys()) if (!key.startsWith('relay-shell:')) stored.remove(key);
  stored.set(APPLIED_KEY, params.get('t')!);
  try {
    sessionStorage.clear();
    // Asked for before the app opens it, so the app finds it empty.
    indexedDB.deleteDatabase(APP_DATABASE);
  } catch {
    // No saved copies to forget.
  }
}

/**
 * Every account has its own phone: what the app keeps on the device is put away when the page
 * around it opens another one, and is back when that account is opened again.
 */
function changePhone(to: string) {
  const from = stored.get(PHONE_KEY) ?? 'none';
  if (from === to && to !== 'none') return;
  const kept: Record<string, string> = {};
  for (const key of stored.keys()) {
    if (/^relay-(preview|shell):/.test(key)) continue;
    kept[key] = stored.get(key)!;
    stored.remove(key);
  }
  if (from !== 'none') stored.set(`${PHONE_KEY}:${from}`, JSON.stringify(kept));
  sessionStorage.clear();
  if (to !== 'none')
    for (const [key, value] of Object.entries(stored.read<Record<string, string>>(`${PHONE_KEY}:${to}`, {})))
      stored.set(key, value);
  stored.set(PHONE_KEY, to);
}

const opening = openAs();
installStorage();
if (opening && params.has('reset')) forget();
if (opening) changePhone(opening);
if (opening && params.get('theme') === 'system') localStorage.removeItem(THEME_KEY);
else if (opening && params.get('theme')) localStorage.setItem(THEME_KEY, params.get('theme')!);
// Until something is changed, every opening starts at the same moment of the preview's day.
installClock(!stored.keys().some((key) => /^relay-preview:(log|draft|world)/.test(key)));

const signedIn: Promise<void> = (async () => {
  if (!opening) return;
  if (opening === 'none') {
    session.end();
    return;
  }
  await api.world.open();
  const member = Object.entries(api.world.members()).find(([, item]) => item.key === opening);
  if (member) session.start(member[0]);
})();

/** The API path a request is for, or null when it is for one of the page's own files. */
function apiPath(url: string): string | null {
  const wanted = new URL(url, document.baseURI);
  const at = wanted.pathname.indexOf('/api/');
  return wanted.host === window.location.host && at >= 0 ? wanted.pathname.slice(at) + wanted.search : null;
}

async function answer(method: string, path: string, body: unknown) {
  await signedIn;
  const id = session.get();
  const result = await api.answer(method, path, body, needsServer);
  if (id !== session.get() || /\/(auth\/me|profile)$/.test(path)) announce();
  // A clone, so the app can never change what is kept here.
  return { ...result, text: result.body == null && result.status !== 200 ? null : JSON.stringify(result.body) };
}

let announced = '';
/** Tells the page around the app who is signed in, and which accounts were made here. */
function announce() {
  if (!api.world.base) return;
  const id = session.get();
  const member = id ? api.world.members()[id] : null;
  // A new account keeps the phone it was made on.
  if (member?.key === id) stored.set(PHONE_KEY, id!);
  const made = Object.entries(api.world.shared.created).map(([key, item]) => ({ key, name: item.me.display_name }));
  const message = { type: 'signed-in', key: member?.key ?? null, made };
  if (JSON.stringify(message) === announced) return;
  announced = JSON.stringify(message);
  tell(message);
}

const parsed = (body: unknown): unknown => {
  if (typeof body !== 'string') return body ?? null;
  try {
    return JSON.parse(body);
  } catch {
    return null;
  }
};

window.fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
  const request = input instanceof Request ? input : null;
  const path = apiPath(request?.url ?? String(input));
  if (path === null) return realFetch(input, init);
  const method = (init?.method ?? request?.method ?? 'GET').toUpperCase();
  const signal = init?.signal ?? request?.signal;
  signal?.throwIfAborted();
  const body = parsed(init?.body ?? (request && method !== 'GET' ? await request.text() : null));
  const { status, text, headers } = await answer(method, path, body);
  signal?.throwIfAborted();
  return new Response(status === 204 ? null : text, {
    status,
    headers: { 'Content-Type': 'application/json', ...headers },
  });
};

/** Only video uploads use this, and they need the server. */
const RealRequest = window.XMLHttpRequest;
class PreviewRequest extends RealRequest {
  private path: string | null = null;
  private method = 'GET';
  private result = { status: 0, text: '' };

  override open(method: string, url: string | URL, ...rest: unknown[]) {
    this.path = apiPath(String(url));
    this.method = method.toUpperCase();
    if (this.path === null) (super.open as (...values: unknown[]) => void)(method, url, ...rest);
  }
  override setRequestHeader(name: string, value: string) {
    if (this.path === null) super.setRequestHeader(name, value);
  }
  override send(body?: Document | XMLHttpRequestBodyInit | null) {
    if (this.path === null) {
      super.send(body);
      return;
    }
    void answer(this.method, this.path, parsed(body)).then(({ status, text }) => {
      this.result = { status, text: text ?? '' };
      this.dispatchEvent(new ProgressEvent('load'));
      this.dispatchEvent(new ProgressEvent('loadend'));
    });
  }
  override get status() {
    return this.path === null ? super.status : this.result.status;
  }
  override get responseText() {
    return this.path === null ? super.responseText : this.result.text;
  }
  override get response() {
    return this.path === null ? super.response : this.result.text;
  }
}
window.XMLHttpRequest = PreviewRequest;

/** The live connection: it says who is signed in and otherwise stays quiet. */
class PreviewSocket extends EventTarget {
  static readonly CONNECTING = 0;
  static readonly OPEN = 1;
  static readonly CLOSING = 2;
  static readonly CLOSED = 3;
  readyState = PreviewSocket.CONNECTING;
  onopen: ((event: Event) => void) | null = null;
  onmessage: ((event: MessageEvent) => void) | null = null;
  onclose: ((event: CloseEvent) => void) | null = null;
  onerror: ((event: Event) => void) | null = null;

  constructor(readonly url: string) {
    super();
    setTimeout(() => {
      if (this.readyState !== PreviewSocket.CONNECTING) return;
      this.readyState = PreviewSocket.OPEN;
      this.emit(new Event('open'));
      this.confirm();
    }, 20);
  }
  send(data: string) {
    if ((parsed(data) as Row | null)?.type === 'session') this.confirm();
  }
  close(code = 1000) {
    if (this.readyState === PreviewSocket.CLOSED) return;
    this.readyState = PreviewSocket.CLOSED;
    setTimeout(() => this.emit(new CloseEvent('close', { code, wasClean: true })), 0);
  }
  private confirm() {
    const user_id = session.get();
    if (!user_id) this.close(4401);
    else
      setTimeout(
        () => this.emit(new MessageEvent('message', { data: JSON.stringify({ type: 'session', user_id }) })),
        0,
      );
  }
  private emit(event: Event) {
    (this as unknown as Record<string, ((event: Event) => void) | null>)[`on${event.type}`]?.(event);
    this.dispatchEvent(event);
  }
}
window.WebSocket = PreviewSocket as unknown as typeof WebSocket;

/** Hides what the page's frame refuses, so the app does not offer it. */
function hide(target: object, name: string, value?: unknown) {
  for (let owner: object | null = target; owner; owner = Object.getPrototypeOf(owner))
    if (Object.prototype.hasOwnProperty.call(owner, name))
      try {
        if (value === undefined) delete (owner as Row)[name];
        else Object.defineProperty(owner, name, { configurable: true, value });
      } catch {
        // Left as it is: the app then sees the frame's own refusal.
      }
}
// No offline worker, so also no update checks and no phone notifications.
hide(Navigator.prototype, 'serviceWorker');
hide(window, 'PushManager');
hide(Navigator.prototype, 'share');
hide(Navigator.prototype, 'canShare');
navigator.sendBeacon = (url, data) => {
  const path = apiPath(String(url));
  if (path !== null) void answer('POST', path, parsed(data));
  return true;
};

// A saved file starts a download, which the page's frame refuses without a word.
const click = HTMLAnchorElement.prototype.click;
HTMLAnchorElement.prototype.click = function (this: HTMLAnchorElement) {
  if (this.download) needsServer('Saving a file');
  else click.call(this);
};

// Pictures of release notes come from GitHub; the preview has copies of the newest ones.
const pictureHere = (address: string) =>
  address.replace(/^https:\/\/raw\.githubusercontent\.com\/.*\/([\w.-]+)$/, './releases/$1');
const setAttribute = HTMLImageElement.prototype.setAttribute;
HTMLImageElement.prototype.setAttribute = function (this: HTMLImageElement, name: string, value: string) {
  setAttribute.call(this, name, name === 'src' ? pictureHere(String(value)) : value);
};
// React sets the property too, once the picture is on the page.
const source = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'src')!;
Object.defineProperty(HTMLImageElement.prototype, 'src', {
  ...source,
  set(value: string) {
    source.set!.call(this, pictureHere(String(value)));
  },
});

window.addEventListener('message', (event) => {
  if (event.source !== window.parent || !event.data?.relayPreview) return;
  if (event.data.type === 'theme') {
    if (event.data.value === 'system') localStorage.removeItem(THEME_KEY);
    else localStorage.setItem(THEME_KEY, event.data.value);
    window.location.reload();
  }
});

tell({ type: 'ready', storageWorks, now: now() });
Object.assign(window, { relayPreview: api });
