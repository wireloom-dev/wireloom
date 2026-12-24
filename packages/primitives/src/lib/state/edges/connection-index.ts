import { signal, untracked, type Signal, type WritableSignal } from '@angular/core';
import { getConnectionLookupKey, type Edge, type HandleType, type NodeConnection } from '@wireloom/kernel';
import { sameEnds } from './same';

/** What somebody follows: the connections of a node, of its handles of one type, or of one handle. */
export interface ConnectionPlace {
  /** Changes when a connection comes to this place or leaves it. */
  readonly version: WritableSignal<number>;
  /** The connections, worked out by the state when they are first read. */
  connections?: Signal<readonly NodeConnection[]>;
}

/** The place within a node: every handle, the handles of one type, or one handle. */
const placeKey = (type?: HandleType, handleId?: string | null): string => getConnectionLookupKey('', type, handleId);

/**
 * Which edges are at which node, kept by whoever writes the edges. Places are made when somebody asks
 * for them, so a node nobody asks about costs one set.
 */
export class ConnectionIndex {
  private readonly attached = new Map<string, Set<string>>();
  private readonly places = new Map<string, Map<string, ConnectionPlace>>();

  /**
   * Takes over one edge.
   *
   * @param before - the edge as it was, `undefined` for a new one
   * @param after - the edge as it is, with the same id, `undefined` when it is gone
   */
  write(before: Edge | undefined, after: Edge | undefined): void {
    if (before && after && sameEnds(before, after)) return;
    if (before) {
      for (const node of [before.source, before.target]) {
        const edges = this.attached.get(node);
        edges?.delete(before.id);
        if (edges?.size === 0) this.attached.delete(node);
      }
      this.touch(before);
    }
    if (after) {
      for (const node of [after.source, after.target]) {
        const edges = this.attached.get(node);
        if (edges) edges.add(after.id);
        else this.attached.set(node, new Set([after.id]));
      }
      this.touch(after);
    }
  }

  /** The ids of the edges at a node, in no particular order. */
  edgesAt(nodeId: string): Iterable<string> {
    return this.attached.get(nodeId) ?? [];
  }

  /** The ids of all nodes with an edge, whether the nodes exist or not. */
  nodeIds(): Iterable<string> {
    return this.attached.keys();
  }

  /** The place to follow; always the same one for the same question. */
  place(nodeId: string, type?: HandleType, handleId?: string | null): ConnectionPlace {
    let places = this.places.get(nodeId);
    if (!places) this.places.set(nodeId, (places = new Map<string, ConnectionPlace>()));
    const key = placeKey(type, handleId);
    let place = places.get(key);
    if (!place) places.set(key, (place = { version: signal(0) }));
    return place;
  }

  /** The order of the edges has changed, and with it the order of the connections. */
  reorder(): void {
    for (const places of this.places.values()) for (const place of places.values()) bump(place);
  }

  private touch({ source, sourceHandle, target, targetHandle }: Edge): void {
    this.touchEnd(source, 'source', sourceHandle);
    this.touchEnd(target, 'target', targetHandle);
  }

  private touchEnd(nodeId: string, type: HandleType, handleId: string | null | undefined): void {
    const places = this.places.get(nodeId);
    if (!places) return;
    for (const key of new Set([placeKey(), placeKey(type), placeKey(type, handleId)])) {
      const place = places.get(key);
      if (place) bump(place);
    }
  }
}

function bump({ version }: ConnectionPlace): void {
  version.set(untracked(version) + 1);
}
