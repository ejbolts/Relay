/** What the preview keeps in this browser. Where the browser refuses, the page around the app keeps
 * it in memory instead: it lasts until that page closes, and works the same until then. */
function working(): Storage | null {
  try {
    const probe = 'relay-preview:probe';
    window.localStorage.setItem(probe, '1');
    window.localStorage.removeItem(probe);
    return window.localStorage;
  } catch {
    return null;
  }
}

function inMemory(values: Record<string, string>): Storage {
  return {
    get length() {
      return Object.keys(values).length;
    },
    clear: () => Object.keys(values).forEach((key) => delete values[key]),
    getItem: (key) => values[key] ?? null,
    key: (index) => Object.keys(values)[index] ?? null,
    removeItem: (key) => void delete values[key],
    setItem: (key, value) => void (values[key] = String(value)),
  };
}

/** The memory of the page around the app: see shell/shell.js. */
function aroundMemory(): Record<string, string> {
  try {
    return (window.parent as unknown as { relayPreviewMemory?: Record<string, string> }).relayPreviewMemory ?? {};
  } catch {
    return {};
  }
}

const browser = working();
export const storageWorks = browser !== null;
const storage = browser ?? inMemory(aroundMemory());
/** What did not fit in the browser's storage: kept for this visit only. */
const extra = new Map<string, string>();

export const stored = {
  get(key: string): string | null {
    return extra.get(key) ?? storage.getItem(key);
  },
  set(key: string, value: string) {
    try {
      storage.setItem(key, value);
      extra.delete(key);
    } catch {
      extra.set(key, value);
    }
  },
  remove(key: string) {
    extra.delete(key);
    storage.removeItem(key);
  },
  /** Every key this page has in the browser, the app's own included. */
  keys(): string[] {
    const kept = Array.from({ length: storage.length }, (_, index) => storage.key(index)!);
    return [...new Set([...extra.keys(), ...kept])];
  },
  read<T>(key: string, fallback: T): T {
    try {
      return JSON.parse(this.get(key) ?? 'null') ?? fallback;
    } catch {
      return fallback;
    }
  },
};

/** Gives the app a working storage where the browser refuses one. */
export function installStorage() {
  if (browser) return;
  Object.defineProperty(window, 'localStorage', { configurable: true, value: storage });
  Object.defineProperty(window, 'sessionStorage', { configurable: true, value: inMemory({}) });
  Object.defineProperty(window, 'indexedDB', { configurable: true, value: undefined });
}
