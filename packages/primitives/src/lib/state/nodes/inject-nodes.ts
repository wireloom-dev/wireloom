import { computed, inject, type Signal } from '@angular/core';
import type { InternalNode, Node } from '@wireloom/kernel';
import { NodesState } from '../../contracts';
import type { MaybeSignal } from '../../types';
import { readMaybeSignal } from '../../utils/coerce';
import { shallowEqual } from '../../utils/shallow-equal';

/** The part of a node {@link injectNodesData} returns. */
export type NodeDataView<NodeType extends Node = Node> = NodeType extends unknown
  ? Pick<NodeType, 'id' | 'type' | 'data'>
  : never;

/** Options of {@link injectNodesInitialized}. */
export interface NodesInitializedOptions {
  /** Whether hidden nodes have to be measured too. `false` by default. */
  readonly includeHiddenNodes?: boolean;
}

/** All nodes. It changes with every move; prefer a narrower function where there is one. */
export function injectNodes<NodeType extends Node = Node>(): Signal<NodeType[]> {
  const nodes = inject(NodesState);
  return computed(() => nodes.list() as NodeType[]);
}

/**
 * One node.
 *
 * @param id - its id, or a signal of it
 */
export function injectNode<NodeType extends Node = Node>(id: MaybeSignal<string>): Signal<NodeType | undefined> {
  const nodes = inject(NodesState);
  return computed(() => nodes.node(readMaybeSignal(id)) as NodeType | undefined);
}

/**
 * One node with its absolute position, size and handles.
 *
 * @param id - its id, or a signal of it
 */
export function injectInternalNode<NodeType extends Node = Node>(
  id: MaybeSignal<string>,
): Signal<InternalNode<NodeType> | undefined> {
  const nodes = inject(NodesState);
  return computed(() => nodes.internalNode(readMaybeSignal(id)) as InternalNode<NodeType> | undefined);
}

/** All nodes with their absolute positions, sizes and handles. */
export function injectInternalNodes<NodeType extends Node = Node>(): Signal<InternalNode<NodeType>[]> {
  const nodes = inject(NodesState);
  return computed(() =>
    nodes.ids().flatMap((id) => (nodes.internalNode(id) as InternalNode<NodeType> | undefined) ?? []),
  );
}

/**
 * The data of one node. It does not change when the node moves or is selected.
 *
 * @param id - its id, or a signal of it
 */
export function injectNodesData<NodeType extends Node = Node>(
  id: MaybeSignal<string>,
): Signal<NodeDataView<NodeType> | undefined>;
/**
 * The data of several nodes. It does not change when a node moves or is selected.
 *
 * @param ids - their ids, or a signal of them; an unknown id is left out
 */
export function injectNodesData<NodeType extends Node = Node>(
  ids: MaybeSignal<readonly string[]>,
): Signal<NodeDataView<NodeType>[]>;
/** Both forms. */
export function injectNodesData(ids: MaybeSignal<string | readonly string[]>): Signal<unknown> {
  const nodes = inject(NodesState);
  const viewOf = (id: string): Signal<NodeDataView | undefined> =>
    computed(
      () => {
        const node = nodes.node(id);
        return node && { id: node.id, type: node.type, data: node.data };
      },
      { equal: shallowEqual },
    );
  // One signal per id, so an id that stays keeps the object it had.
  const views = computed(() => {
    const value = readMaybeSignal(ids);
    return typeof value === 'string' ? viewOf(value) : value.map(viewOf);
  });
  return computed(
    () => {
      const current = views();
      return Array.isArray(current) ? current.flatMap((view) => view() ?? []) : current();
    },
    { equal: shallowEqual },
  );
}

/**
 * Whether all nodes have been measured. `false` for a flow without nodes.
 *
 * @param options - whether hidden nodes count
 */
export function injectNodesInitialized(options: NodesInitializedOptions = {}): Signal<boolean> {
  const nodes = inject(NodesState);
  if (!options.includeHiddenNodes) return nodes.nodesInitialized;
  return computed(() => nodes.nodesInitialized() && nodes.hiddenIds().every((id) => nodes.measured(id) !== undefined));
}
