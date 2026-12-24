import type { StorageAdapter } from './snapshot';

const store = 'snapshots';

/**
 * Stores snapshots in IndexedDB. It has room for large diagrams and does not stop the page while it writes.
 *
 * @param database - the name of the database, which the adapter creates. Do not use one that is there already
 */
export function indexedDbAdapter(database = 'wireloom'): StorageAdapter {
  let opened: IDBDatabase | undefined;

  const open = (): Promise<IDBDatabase> =>
    new Promise((resolve, reject) => {
      const request = indexedDB.open(database, 1);
      request.onupgradeneeded = () => {
        request.result.createObjectStore(store);
      };
      request.onsuccess = () => {
        opened = request.result;
        // Another tab wants to delete or change the database, or the browser has closed it.
        opened.onversionchange = () => {
          opened?.close();
          opened = undefined;
        };
        opened.onclose = () => {
          opened = undefined;
        };
        resolve(request.result);
      };
      request.onerror = () => {
        reject(request.error ?? new Error('The database cannot be opened.'));
      };
    });

  const ask = async <Result>(
    mode: IDBTransactionMode,
    question: (snapshots: IDBObjectStore) => IDBRequest<Result>,
  ): Promise<Result> => {
    // No wait when it is open: a page that is about to go away has no time for one.
    const transaction = (opened ?? (await open())).transaction(store, mode);
    const request = question(transaction.objectStore(store));
    return new Promise((resolve, reject) => {
      // Written when the transaction is complete, and not when the request is.
      transaction.oncomplete = () => {
        resolve(request.result);
      };
      transaction.onabort = () => {
        reject(transaction.error ?? new Error('The database has given up.'));
      };
    });
  };

  return {
    load: (key) => ask<unknown>('readonly', (snapshots) => snapshots.get(key)),
    save: async (key, snapshot) => {
      await ask('readwrite', (snapshots) => snapshots.put(snapshot, key));
    },
    remove: async (key) => {
      await ask('readwrite', (snapshots) => snapshots.delete(key));
    },
  };
}
