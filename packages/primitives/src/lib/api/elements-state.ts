import { signal, type WritableSignal } from '@angular/core';
import {
  applyEdgeChanges,
  applyNodeChanges,
  type Edge,
  type EdgeChange,
  type Node,
  type NodeChange,
} from '@wireloom/kernel';

/** A signal of a list that can apply changesets. */
export interface ElementsSignal<Element, Change> extends WritableSignal<Element[]> {
  /**
   * Applies changes, as the flow does.
   *
   * @param changes - a changeset of `(nodeChanges)` or `(edgeChanges)`, or a list of changes
   */
  apply(changes: Iterable<Change>): void;
}

function elementsState<Element, Change>(
  initial: Element[],
  applyChanges: (elements: Element[], changes: Iterable<Change>) => Element[],
): ElementsSignal<Element, Change> {
  const elements = signal(initial);
  return Object.assign(elements, {
    apply: (changes: Iterable<Change>) => {
      elements.update((before) => applyChanges(before, changes));
    },
  });
}

/**
 * The nodes of a controlled flow, for a component or a service outside of it.
 *
 * @param initial - the first nodes
 *
 * @example
 * ```ts
 * readonly nodes = nodesState(initialNodes);
 * // <wire-loom controlled [nodes]="nodes()" (nodeChanges)="nodes.apply($event)" />
 * ```
 */
export function nodesState<NodeType extends Node = Node>(
  initial: NodeType[] = [],
): ElementsSignal<NodeType, NodeChange<NodeType>> {
  return elementsState(initial, applyNodeChanges<NodeType>);
}

/**
 * The edges of a controlled flow, for a component or a service outside of it.
 *
 * @param initial - the first edges
 */
export function edgesState<EdgeType extends Edge = Edge>(
  initial: EdgeType[] = [],
): ElementsSignal<EdgeType, EdgeChange<EdgeType>> {
  return elementsState(initial, applyEdgeChanges<EdgeType>);
}
