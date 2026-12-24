/*
 * Public API of @wireloom/plugins/persistence: saving and restoring a flow.
 */
export { fromSnapshot, toSnapshot } from './convert-snapshot';
export { type FlowPersistence, type RestoreOptions } from './flow-persistence';
export { indexedDbAdapter } from './indexed-db-adapter';
export { injectPersistence } from './inject-persistence';
export { localStorageAdapter } from './local-storage-adapter';
export { PersistenceError, type PersistenceErrorCode } from './persistence-error';
export {
  type FlowSnapshot,
  type SnapshotMigration,
  type SnapshotMigrations,
  type StorageAdapter,
  type StoredDocument,
  type StoredElement,
} from './snapshot';
export { WlPersistence } from './wl-persistence';
