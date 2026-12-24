import type { StorageAdapter } from './snapshot';

/** The storage of the page. Only a flow in a browser asks for it. */
// eslint-disable-next-line wl/fenced-browser-globals -- runs when a flow loads or saves, which it does not on the server
const storage = (): Storage => localStorage;

/**
 * Stores snapshots in `localStorage`, as JSON. It is quick to set up and works when a page is closed. All pages of an
 * origin share about 5 MB, and saving stops the page for as long as it takes: for large diagrams use
 * {@link indexedDbAdapter}.
 */
export function localStorageAdapter(): StorageAdapter {
  return {
    load: (key) => {
      const text = storage().getItem(key);
      return text === null ? undefined : (JSON.parse(text) as unknown);
    },
    save: (key, snapshot) => {
      storage().setItem(key, JSON.stringify(snapshot));
    },
    remove: (key) => {
      storage().removeItem(key);
    },
  };
}
