// The two designs measured against (a). Written to be as fast as each design allows.
import { computed, signal, untracked, type Signal, type WritableSignal } from '@angular/core';
import {
  resolveEndpoints,
  resolveGeometry,
  sameEndpoints,
  sameGeometry,
  sameIds,
  type Counters,
  type Edge,
  type Endpoints,
  type EntityStore,
  type Geometry,
  type Move,
  type Node,
} from './model';

/** Design (b): one signal holds the array; a `computed` per id. */
export class ArraySignalStore implements EntityStore {
  readonly counters: Counters = { geometry: 0, endpoints: 0 };
  private readonly nodes = signal<readonly Node[]>([]);
  private readonly edges = signal<readonly Edge[]>([]);
  private readonly lookup = computed(() => new Map(this.nodes().map((n) => [n.id, n])));
  private readonly edgeLookup = computed(() => new Map(this.edges().map((e) => [e.id, e])));
  private readonly perNode = new Map<string, Signal<Node | undefined>>();
  private readonly perGeometry = new Map<string, Signal<Geometry | undefined>>();
  private readonly perEdge = new Map<string, Signal<Endpoints | undefined>>();
  /** Rebuilt when the array is replaced, so that a move does not search it. */
  private index = new Map<string, number>();

  readonly nodeIds = computed(() => this.nodes().map((n) => n.id), { equal: sameIds });
  readonly edgeIds = computed(() => this.edges().map((e) => e.id), { equal: sameIds });

  setNodes(next: readonly Node[]): void {
    this.index = new Map(next.map((n, i) => [n.id, i]));
    this.nodes.set(next);
  }

  setEdges(next: readonly Edge[]): void {
    this.edges.set(next);
  }

  clear(): void {
    this.setEdges([]);
    this.setNodes([]);
    this.perNode.clear();
    this.perGeometry.clear();
    this.perEdge.clear();
  }

  node(id: string): Node | undefined {
    let value = this.perNode.get(id);
    if (!value) this.perNode.set(id, (value = computed(() => this.lookup().get(id))));
    return value();
  }

  geometry(id: string): Geometry | undefined {
    let value = this.perGeometry.get(id);
    if (!value) {
      value = computed(
        () => {
          const node = this.node(id);
          if (!node) return undefined;
          const parent = node.parentId === undefined ? undefined : this.geometry(node.parentId);
          return resolveGeometry(node, parent, this.counters);
        },
        { equal: sameGeometry },
      );
      this.perGeometry.set(id, value);
    }
    return value();
  }

  endpoints(edgeId: string): Endpoints | undefined {
    let value = this.perEdge.get(edgeId);
    if (!value) {
      value = computed(
        () => {
          const edge = this.edgeLookup().get(edgeId);
          if (!edge) return undefined;
          const source = this.geometry(edge.source);
          const target = this.geometry(edge.target);
          return source && target ? resolveEndpoints(source, target, this.counters) : undefined;
        },
        { equal: sameEndpoints },
      );
      this.perEdge.set(edgeId, value);
    }
    return value();
  }

  move(moves: readonly Move[]): void {
    const next = untracked(this.nodes).slice();
    for (const [id, position] of moves) {
      const at = this.index.get(id);
      const node = at === undefined ? undefined : next[at];
      if (at !== undefined && node) next[at] = { ...node, position };
    }
    this.nodes.set(next);
  }

  snapshot(): readonly Node[] {
    return untracked(this.nodes);
  }
}

interface Record_ {
  node: Node;
  geometry: Geometry;
  readonly version: WritableSignal<number>;
}

interface EdgeRecord {
  edge: Edge;
  endpoints: Endpoints | undefined;
  readonly version: WritableSignal<number>;
}

/**
 * Design (c): plain mutable records and a version signal per id. Derived values are not `computed`, so the
 * write path has to work them out eagerly for the whole subtree and its edges, rendered or not.
 */
export class VersionSignalStore implements EntityStore {
  readonly counters: Counters = { geometry: 0, endpoints: 0 };
  private readonly records = new Map<string, Record_>();
  private readonly edgeRecords = new Map<string, EdgeRecord>();
  private readonly children = new Map<string, Set<string>>();
  private readonly connections = new Map<string, Set<EdgeRecord>>();
  private readonly order = signal<readonly string[]>([], { equal: sameIds });
  private readonly edgeOrder = signal<readonly string[]>([], { equal: sameIds });
  readonly nodeIds = this.order.asReadonly();
  readonly edgeIds = this.edgeOrder.asReadonly();

  setNodes(next: readonly Node[]): void {
    const keep = new Set<string>();
    const changed: string[] = [];
    this.children.clear();
    for (const node of next) {
      keep.add(node.id);
      if (node.parentId !== undefined) {
        let set = this.children.get(node.parentId);
        if (!set) this.children.set(node.parentId, (set = new Set()));
        set.add(node.id);
      }
      const record = this.records.get(node.id);
      if (!record) {
        this.records.set(node.id, { node, geometry: ORIGIN, version: signal(0) });
        changed.push(node.id);
      } else if (record.node !== node) {
        record.node = node;
        changed.push(node.id);
      }
    }
    for (const [id, record] of this.records) {
      if (keep.has(id)) continue;
      this.records.delete(id);
      bump(record.version);
    }
    this.refresh(changed);
    this.order.set([...keep]);
  }

  setEdges(next: readonly Edge[]): void {
    const keep = new Set<string>();
    this.connections.clear();
    for (const edge of next) {
      keep.add(edge.id);
      let record = this.edgeRecords.get(edge.id);
      if (!record) this.edgeRecords.set(edge.id, (record = { edge, endpoints: undefined, version: signal(0) }));
      record.edge = edge;
      for (const id of [edge.source, edge.target]) {
        let set = this.connections.get(id);
        if (!set) this.connections.set(id, (set = new Set()));
        set.add(record);
      }
      this.reconnect(record);
    }
    for (const [id, record] of this.edgeRecords) {
      if (keep.has(id)) continue;
      this.edgeRecords.delete(id);
      bump(record.version);
    }
    this.edgeOrder.set([...keep]);
  }

  clear(): void {
    this.setEdges([]);
    this.setNodes([]);
  }

  node(id: string): Node | undefined {
    const record = this.records.get(id);
    record?.version();
    return record?.node;
  }

  geometry(id: string): Geometry | undefined {
    const record = this.records.get(id);
    record?.version();
    return record?.geometry;
  }

  endpoints(edgeId: string): Endpoints | undefined {
    const record = this.edgeRecords.get(edgeId);
    record?.version();
    return record?.endpoints;
  }

  move(moves: readonly Move[]): void {
    const changed: string[] = [];
    for (const [id, position] of moves) {
      const record = this.records.get(id);
      if (!record) continue;
      record.node = { ...record.node, position };
      changed.push(id);
    }
    this.refresh(changed);
  }

  snapshot(): readonly Node[] {
    return untracked(this.order).map((id) => (this.records.get(id) as Record_).node);
  }

  private refresh(changed: readonly string[]): void {
    const done = new Set<string>();
    const edges = new Set<EdgeRecord>();
    const visit = (id: string): void => {
      const record = this.records.get(id);
      if (!record || done.has(id)) return;
      done.add(id);
      const parentId = record.node.parentId;
      if (parentId !== undefined) visit(parentId);
      const parent = parentId === undefined ? undefined : this.records.get(parentId)?.geometry;
      record.geometry = resolveGeometry(record.node, parent, this.counters);
      bump(record.version);
      for (const edge of this.connections.get(id) ?? []) edges.add(edge);
    };
    const walk = (id: string): void => {
      visit(id);
      for (const child of this.children.get(id) ?? []) {
        done.delete(child);
        walk(child);
      }
    };
    for (const id of changed) walk(id);
    for (const edge of edges) this.reconnect(edge);
  }

  private reconnect(record: EdgeRecord): void {
    const source = this.records.get(record.edge.source)?.geometry;
    const target = this.records.get(record.edge.target)?.geometry;
    record.endpoints = source && target ? resolveEndpoints(source, target, this.counters) : undefined;
    bump(record.version);
  }
}

const ORIGIN: Geometry = { x: 0, y: 0, width: 0, height: 0, z: 0 };

function bump(version: WritableSignal<number>): void {
  untracked(() => version.update((v) => v + 1));
}
