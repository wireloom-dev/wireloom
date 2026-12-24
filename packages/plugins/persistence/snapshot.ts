import type { Edge, Node, Viewport } from '@wireloom/kernel';

/** A diagram as it is stored: plain data, for `JSON.stringify` or for a database. */
export interface FlowSnapshot {
  /** Says what it is. */
  readonly type: 'wireloom/flow';
  /** The version of this shape. The library changes it when its own data model changes. */
  readonly format: 1;
  /** The version of the data of your application, from `snapshotVersion`. */
  readonly version: number;
  /** The nodes, without the selection and what a gesture leaves in them. */
  readonly nodes: readonly Node[];
  /** The edges, without the selection. */
  readonly edges: readonly Edge[];
  /** What was visible. */
  readonly viewport: Viewport;
}

/** A node or an edge of an older version. Nothing but plain data is known about it. */
export type StoredElement = Readonly<Record<string, unknown>>;

/** What a migration gets and returns. */
export interface StoredDocument {
  /** The nodes of the older version. */
  readonly nodes: readonly StoredElement[];
  /** The edges of the older version. */
  readonly edges: readonly StoredElement[];
  /** The viewport. */
  readonly viewport: Viewport;
}

/** Brings a document from one version to the next. */
export type SnapshotMigration = (document: StoredDocument) => StoredDocument;

/** The migrations, by the version they start from: the one at `1` makes version 2 of version 1. */
export type SnapshotMigrations = Readonly<Record<number, SnapshotMigration>>;

/**
 * Where a flow stores its snapshots. Both functions may return at once or with a promise, and may throw or reject.
 * `save` is never called again before the last one is done, except when the page is about to go away.
 *
 * @example
 * ```ts
 * const server: StorageAdapter = {
 *   load: async (key) => {
 *     const response = await fetch(`/diagrams/${key}`);
 *     if (response.status === 404) return undefined;
 *     if (!response.ok) throw new Error(response.statusText);
 *     return response.json();
 *   },
 *   save: async (key, snapshot) => {
 *     const body = JSON.stringify(snapshot);
 *     const response = await fetch(`/diagrams/${key}`, { method: 'PUT', body });
 *     if (!response.ok) throw new Error(response.statusText);
 *   },
 *   remove: async (key) => {
 *     await fetch(`/diagrams/${key}`, { method: 'DELETE' });
 *   },
 * };
 * ```
 */
export interface StorageAdapter {
  /**
   * Reads what is stored. The flow checks it, so it can be passed on as it is.
   *
   * @param key - from `wlPersistence`
   * @returns `undefined` or `null` when there is nothing
   */
  load(key: string): unknown;
  /**
   * Stores a snapshot in the place of the one before.
   *
   * @param key - from `wlPersistence`
   * @param snapshot - plain data
   */
  save(key: string, snapshot: FlowSnapshot): void | Promise<void>;
  /**
   * Removes what is stored.
   *
   * @param key - from `wlPersistence`
   */
  remove(key: string): void | Promise<void>;
}
