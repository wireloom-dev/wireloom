// Derived indexes, maintained by the write path: plain sets, one optional signal per queried key, no effect.
import { computed, signal, untracked, type WritableSignal } from '@angular/core';
import type { Edge, Node } from './model';

export class FlowIndexes {
  private readonly connectionsByNode = new Map<string, Set<string>>();
  private readonly childrenByParent = new Map<string, Set<string>>();
  /** Remembered here, so that an entity whose value lives in a directive needs no previous value. */
  private readonly parentOf = new Map<string, string>();
  private readonly selectedNodes = new Set<string>();
  private readonly selectedEdges = new Set<string>();
  private readonly moved = new Set<string>();
  /** Created when somebody asks for a key, so an unqueried node costs nothing. */
  private readonly connectionVersions = new Map<string, WritableSignal<number>>();
  private readonly selectedNodeVersion = signal(0);
  private readonly selectedEdgeVersion = signal(0);
  private readonly dirtyEpoch = signal(0);

  readonly selectedNodeIds = computed(() => {
    this.selectedNodeVersion();
    return [...this.selectedNodes];
  });
  readonly selectedEdgeIds = computed(() => {
    this.selectedEdgeVersion();
    return [...this.selectedEdges];
  });
  /** Changes when the spatial service has something to drain. */
  readonly spatialEpoch = this.dirtyEpoch.asReadonly();

  connections(nodeId: string): readonly string[] {
    let version = this.connectionVersions.get(nodeId);
    if (!version) this.connectionVersions.set(nodeId, (version = signal(0)));
    version();
    return [...(this.connectionsByNode.get(nodeId) ?? [])];
  }

  children(parentId: string): readonly string[] {
    return [...(this.childrenByParent.get(parentId) ?? [])];
  }

  /** Whether an edge or a child still refers to the id. */
  references(id: string): boolean {
    return this.connectionsByNode.has(id) || this.childrenByParent.has(id);
  }

  /**
   * Returns the ids whose bounds may have changed since the last drain: the written nodes and their
   * descendants. The write records only the node itself, so moving a parent is O(1) until somebody asks.
   */
  drainDirty(): string[] {
    const out = new Set<string>();
    const visit = (id: string): void => {
      if (out.has(id)) return;
      out.add(id);
      for (const child of this.childrenByParent.get(id) ?? []) visit(child);
    };
    for (const id of this.moved) visit(id);
    this.moved.clear();
    return [...out];
  }

  nodeWritten(id: string, next: Node | undefined): void {
    const before = this.parentOf.get(id);
    const after = next?.parentId;
    if (before !== after) {
      if (before !== undefined) remove(this.childrenByParent, before, id);
      if (after === undefined) this.parentOf.delete(id);
      else {
        add(this.childrenByParent, after, id);
        this.parentOf.set(id, after);
      }
    }
    this.select(this.selectedNodes, this.selectedNodeVersion, id, !!next?.selected);
    if (this.moved.size === 0) untracked(() => this.dirtyEpoch.update((v) => v + 1));
    this.moved.add(id);
  }

  edgeWritten(id: string, previous: Edge | undefined, next: Edge | undefined): void {
    if (previous?.source !== next?.source || previous?.target !== next?.target) {
      for (const node of ends(previous)) {
        remove(this.connectionsByNode, node, id);
        this.bump(node);
      }
      for (const node of ends(next)) {
        add(this.connectionsByNode, node, id);
        this.bump(node);
      }
    }
    this.select(this.selectedEdges, this.selectedEdgeVersion, id, !!next?.selected);
  }

  private bump(nodeId: string): void {
    const version = this.connectionVersions.get(nodeId);
    if (version) untracked(() => version.update((v) => v + 1));
  }

  private select(set: Set<string>, version: WritableSignal<number>, id: string, selected: boolean): void {
    if (set.has(id) === selected) return;
    if (selected) set.add(id);
    else set.delete(id);
    untracked(() => version.update((v) => v + 1));
  }
}

function ends(edge: Edge | undefined): readonly string[] {
  return edge ? [edge.source, edge.target] : [];
}

function add(map: Map<string, Set<string>>, key: string, value: string): void {
  let set = map.get(key);
  if (!set) map.set(key, (set = new Set()));
  set.add(value);
}

function remove(map: Map<string, Set<string>>, key: string, value: string): void {
  const set = map.get(key);
  set?.delete(value);
  if (set?.size === 0) map.delete(key);
}
