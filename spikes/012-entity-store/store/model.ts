// Stand-ins for the kernel model (WP-006) and the kernel geometry functions: small, pure, counted.
import type { Signal } from '@angular/core';

export interface XY {
  readonly x: number;
  readonly y: number;
}

export interface Node {
  readonly id: string;
  readonly position: XY;
  readonly parentId?: string | undefined;
  readonly width?: number | undefined;
  readonly height?: number | undefined;
  readonly selected?: boolean | undefined;
  readonly data?: unknown;
}

export interface Edge {
  readonly id: string;
  readonly source: string;
  readonly target: string;
  readonly selected?: boolean | undefined;
}

/** Absolute position, size and z-order of a node. */
export interface Geometry {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly z: number;
}

export interface Endpoints {
  readonly sx: number;
  readonly sy: number;
  readonly tx: number;
  readonly ty: number;
}

/** How often a derived fact was computed. */
export interface Counters {
  geometry: number;
  endpoints: number;
}

export function resolveGeometry(node: Node, parent: Geometry | undefined, counters: Counters): Geometry {
  counters.geometry++;
  const lift = node.selected ? 1000 : 0;
  return {
    x: node.position.x + (parent?.x ?? 0),
    y: node.position.y + (parent?.y ?? 0),
    width: node.width ?? 150,
    height: node.height ?? 40,
    z: parent ? Math.max(parent.z + 1, lift) : lift,
  };
}

export function resolveEndpoints(source: Geometry, target: Geometry, counters: Counters): Endpoints {
  counters.endpoints++;
  return {
    sx: source.x + source.width / 2,
    sy: source.y + source.height,
    tx: target.x + target.width / 2,
    ty: target.y,
  };
}

export function sameGeometry(a: Geometry | undefined, b: Geometry | undefined): boolean {
  return (
    a === b || (!!a && !!b && a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height && a.z === b.z)
  );
}

export function sameEndpoints(a: Endpoints | undefined, b: Endpoints | undefined): boolean {
  return a === b || (!!a && !!b && a.sx === b.sx && a.sy === b.sy && a.tx === b.tx && a.ty === b.ty);
}

export function sameIds(a: readonly string[], b: readonly string[]): boolean {
  return a === b || (a.length === b.length && a.every((id, i) => id === b[i]));
}

export type Move = readonly [id: string, position: XY];

/** What all three designs offer to views and to the benchmark. Every read is reactive. */
export interface EntityStore {
  readonly counters: Counters;
  readonly nodeIds: Signal<readonly string[]>;
  readonly edgeIds: Signal<readonly string[]>;
  setNodes(nodes: readonly Node[]): void;
  setEdges(edges: readonly Edge[]): void;
  clear(): void;
  node(id: string): Node | undefined;
  geometry(id: string): Geometry | undefined;
  endpoints(edgeId: string): Endpoints | undefined;
  /** One drag frame. */
  move(moves: readonly Move[]): void;
  /** The array for a two-way write-back. */
  snapshot(): readonly Node[];
}
