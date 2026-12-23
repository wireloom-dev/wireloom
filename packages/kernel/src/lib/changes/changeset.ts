/*
 * The changes of one transaction as the outputs carry them.
 * Adapted from packages/system/src/changes/index.ts of xyflow at 510a0c407862.
 */
import type { AddChange, Edge, EdgeBase, EdgeChange, Node, NodeBase, NodeChange } from '../model/index.js';
import { applyChanges, type AnyChange } from './apply.js';

/**
 * A batch of changes that can be inspected, reduced, extended and applied. Handlers receive its
 * subclasses `NodeChangeset` and `EdgeChangeset`.
 */
export abstract class Changeset<
  ElementType extends NodeBase | EdgeBase,
  ChangeType extends { id: string; type: string },
> {
  private readonly addChanges = new Map<string, ChangeType>();
  private readonly changeMap = new Map<string, ChangeType[]>();

  /** @param changes - The first changes. */
  constructor(changes: ChangeType[] = []) {
    this.add(changes);
  }

  /**
   * Queues a change, or several. An element has at most one `add` change: a second one takes the
   * place of the first.
   */
  add(change: ChangeType | ChangeType[]): void {
    for (const next of Array.isArray(change) ? change : [change]) {
      const queued = this.changeMap.get(next.id);
      if (next.type === 'add') this.addChanges.set(next.id, next);
      else if (queued) queued.push(next);
      else this.changeMap.set(next.id, [next]);
    }
  }

  /** Removes one change, found by reference. */
  remove(change: ChangeType): void {
    if (this.addChanges.get(change.id) === change) this.addChanges.delete(change.id);
    const queued = this.changeMap.get(change.id);
    const index = queued?.indexOf(change) ?? -1;
    if (!queued || index < 0) return;
    // The list of the last change stays intact for a handler that is iterating it, as upstream.
    if (queued.length === 1) this.changeMap.delete(change.id);
    else queued.splice(index, 1);
  }

  /** The changes of one element, without its `add` change. */
  getForElement(elementId: string): ChangeType[] {
    return this.changeMap.get(elementId) ?? [];
  }

  /** Drops every change of one element, its `add` change included. */
  removeForElement(elementId: string): void {
    this.changeMap.delete(elementId);
    this.addChanges.delete(elementId);
  }

  /** Drops every change. */
  clear(): void {
    this.changeMap.clear();
    this.addChanges.clear();
  }

  /** Whether there is no change. */
  isEmpty(): boolean {
    return this.changeMap.size === 0 && this.addChanges.size === 0;
  }

  /** Every change: the `add` changes first, then the others element by element. */
  *[Symbol.iterator](): Iterator<ChangeType> {
    yield* this.addChanges.values();
    for (const changes of this.changeMap.values()) yield* changes;
  }

  /** The changes of one type, such as `'position'` or `'select'`. */
  getByType<T extends ChangeType['type']>(changeType: T): Extract<ChangeType, { type: T }>[] {
    return this.toArray().filter((change): change is Extract<ChangeType, { type: T }> => change.type === changeType);
  }

  /** The elements this changeset adds. */
  getNewElements(): ElementType[] {
    // Only `add` changes are in this map.
    return Array.from(this.addChanges.values(), (change) => (change as unknown as AddChange<ElementType>).item);
  }

  /** Every change as an array, in the order of the iteration. */
  toArray(): ChangeType[] {
    return [...this];
  }

  /** The elements after the changes; `elements` stays as it is. */
  applyTo(elements: readonly ElementType[]): ElementType[] {
    return applyChanges(elements, this as unknown as Iterable<AnyChange<ElementType>>);
  }
}

/**
 * The changes of nodes, as `(nodeChanges)` carries them.
 *
 * @example
 * ```ts
 * for (const change of changes.getByType('remove')) if (isLocked(change.id)) changes.remove(change);
 * nodes = changes.applyTo(nodes);
 * ```
 */
export class NodeChangeset<NodeType extends NodeBase = Node> extends Changeset<NodeType, NodeChange<NodeType>> {
  /** The changes of one node, without its `add` change. */
  getForNode(nodeId: string): NodeChange<NodeType>[] {
    return this.getForElement(nodeId);
  }

  /** Drops every change of one node, its `add` change included. */
  removeForNode(nodeId: string): void {
    this.removeForElement(nodeId);
  }

  /** The nodes this changeset adds. */
  getNewNodes(): NodeType[] {
    return this.getNewElements();
  }
}

/**
 * The changes of edges, as `(edgeChanges)` carries them.
 *
 * @example
 * ```ts
 * changes.add(selectionChange('e1', true));
 * edges = changes.applyTo(edges);
 * ```
 */
export class EdgeChangeset<EdgeType extends EdgeBase = Edge> extends Changeset<EdgeType, EdgeChange<EdgeType>> {
  /** The changes of one edge, without its `add` change. */
  getForEdge(edgeId: string): EdgeChange<EdgeType>[] {
    return this.getForElement(edgeId);
  }

  /** Drops every change of one edge, its `add` change included. */
  removeForEdge(edgeId: string): void {
    this.removeForElement(edgeId);
  }

  /** The edges this changeset adds. */
  getNewEdges(): EdgeType[] {
    return this.getNewElements();
  }
}
