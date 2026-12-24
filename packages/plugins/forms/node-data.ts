import { computed, untracked, type Signal } from '@angular/core';
import { dataChange } from '@wireloom/kernel';
import { injectFlowRuntime, injectNodeId } from '@wireloom/primitives';
import { isSame } from './same';

/** Which node a form edits, and how its edits are called. */
export interface NodeFormOptions {
  /**
   * The node, for a form outside of it, such as a side panel. With a function the form follows it to another node;
   * for `null` the form is empty and writes nothing.
   *
   * @default the node around the caller
   */
  readonly nodeId?: string | (() => string | null | undefined);
  /**
   * The label of the transactions, for a history and for whoever else hears of them.
   *
   * @default 'edit'
   */
  readonly label?: string;
}

/** Fields of `data` by name. */
export type Fields = Readonly<Record<string, unknown>>;

/** The data of one node, as a form reads and writes them. */
export interface NodeData {
  /** The node, `null` without one. */
  readonly id: Signal<string | null>;
  /** The data, on top of the defaults. */
  readonly saved: Signal<Fields>;
  /** Writes the fields that are different, in one transaction. */
  write(fields: Fields): void;
}

/**
 * Finds the data of the node a form is for. Call it in an injection context.
 *
 * @param options - the options of the form
 * @param defaults - what a field has that the data leave out
 */
export function injectNodeData({ nodeId, label = 'edit' }: NodeFormOptions, defaults: Fields): NodeData {
  const { nodes, transactions } = injectFlowRuntime();
  const wanted = nodeId ?? injectNodeId();
  const id = computed(() => (typeof wanted === 'string' ? wanted : (wanted() ?? null)));
  const data = computed(() => {
    const node = id();
    return node === null ? undefined : nodes.node(node)?.data;
  });
  const saved = computed<Fields>(() => ({ ...defaults, ...data() }));
  return {
    id,
    saved,
    write: (fields) => {
      untracked(() => {
        const node = id();
        const changed = Object.entries(fields).filter(([key, value]) => !isSame(value, saved()[key]));
        if (node === null || changed.length === 0) return;
        transactions.commit(
          { nodeChanges: [dataChange(node, Object.fromEntries(changed))] },
          { origin: 'user', label },
        );
      });
    },
  };
}
