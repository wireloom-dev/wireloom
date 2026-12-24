import { computed, type Signal } from '@angular/core';
import { nodeHasDimensions, type InternalNode, type Node } from '@wireloom/kernel';
import { NodesState } from '../../contracts';
import type { MaybeSignal } from '../../types';
import { readMaybeSignal } from '../../utils/coerce';
import { shallowEqual } from '../../utils/shallow-equal';
import { injectInFlow } from '../../utils/inject-in-flow';

/** The part of a node {@link injectNodesData} returns. */
export type NodeDataView<NodeType extends Node = Node> = NodeType extends unknown
  ? Pick<NodeType, 'id' | 'type' | 'data'>
  : never;

/** Options of {@link injectNodesInitialized}. */
export interface NodesInitializedOptions {
  /**
   * Whether hidden nodes count too. They are not in the page, so what counts is that their size and
   * their handles are known, for example from the data. `false` by default.
   */
  readonly includeHiddenNodes?: boolean;
}

/** All nodes. It changes with every move; prefer a narrower function where there is one. */
export function injectNodes<NodeType extends Node = Node>(): Signal<NodeType[]> {
  const nodes = injectInFlow(NodesState);
  return computed(() => nodes.list() as NodeType[]);
}

/**
 * One node.
 *
 * @param id - its id, or a signal of it
 */
export function injectNode<NodeType extends Node = Node>(id: MaybeSignal<string>): Signal<NodeType | undefined> {
  const nodes = injectInFlow(NodesState);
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
  const nodes = injectInFlow(NodesState);
  return computed(() => nodes.internalNode(readMaybeSignal(id)) as InternalNode<NodeType> | undefined);
}

/** All nodes with their absolute positions, sizes and handles. */
export function injectInternalNodes<NodeType extends Node = Node>(): Signal<InternalNode<NodeType>[]> {
  const nodes = injectInFlow(NodesState);
  return computed(() =>
    nodes.ids().flatMap((id) => (nodes.internalNode(id) as InternalNode<NodeType> | undefined) ?? []),
  );
}

/**
 * The data of one node. It does not change when the node moves or is selected.
 *
 * @param id - its id, or a signal of it
 * @returns `null` without an id, and when there is no such node
 */
export function injectNodesData<NodeType extends Node = Node>(
  id: MaybeSignal<string | null | undefined>,
): Signal<NodeDataView<NodeType> | null>;
/**
 * The data of several nodes. It does not change when a node moves or is selected.
 *
 * @param ids - their ids, or a signal of them; an unknown id is left out
 */
export function injectNodesData<NodeType extends Node = Node>(
  ids: MaybeSignal<readonly string[]>,
): Signal<NodeDataView<NodeType>[]>;
/** Both forms. */
export function injectNodesData(ids: MaybeSignal<string | readonly string[] | null | undefined>): Signal<unknown> {
  const nodes = injectInFlow(NodesState);
  const viewOf = (id: string): Signal<NodeDataView | null> =>
    computed(
      () => {
        const node = nodes.node(id);
        return node ? { id: node.id, type: node.type, data: node.data } : null;
      },
      { equal: shallowEqual },
    );
  // One signal per id, so a node that did not change keeps its object.
  const views = computed(() => {
    const value = readMaybeSignal(ids);
    if (typeof value === 'string') return viewOf(value);
    return value ? value.map(viewOf) : null;
  });
  return computed(
    () => {
      const current = views();
      return Array.isArray(current) ? current.flatMap((view) => view() ?? []) : (current?.() ?? null);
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
  const nodes = injectInFlow(NodesState);
  if (!options.includeHiddenNodes) return nodes.nodesInitialized;
  const isKnown = (node: InternalNode | undefined): boolean =>
    node?.internals.handleBounds !== undefined && nodeHasDimensions(node);
  return computed(() => nodes.nodesInitialized() && nodes.hiddenIds().every((id) => isKnown(nodes.internalNode(id))));
}
