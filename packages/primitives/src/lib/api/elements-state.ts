import type { WritableSignal } from '@angular/core';
import type { Edge, EdgeChange, Node, NodeChange } from '@wireloom/kernel';
import { notImplemented } from '../utils/not-implemented';

/** A signal of a list that can apply changesets. */
export interface ElementsSignal<Element, Change> extends WritableSignal<Element[]> {
  /**
   * Applies changes, as the flow does.
   *
   * @param changes - a changeset of `(nodeChanges)` or `(edgeChanges)`, or a list of changes
   */
  apply(changes: Iterable<Change>): void;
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
  return notImplemented('WP-170', initial);
}

/**
 * The edges of a controlled flow, for a component or a service outside of it.
 *
 * @param initial - the first edges
 */
export function edgesState<EdgeType extends Edge = Edge>(
  initial: EdgeType[] = [],
): ElementsSignal<EdgeType, EdgeChange<EdgeType>> {
  return notImplemented('WP-170', initial);
}
