// The state of a graph as columns: one typed array for each field instead of one object for each node.

/** The bits in the flags of a node or an edge. */
export const SELECTED = 1;
export const DELETED = 2;

/** The bytes of a label. Longer ones are cut, and the prototype knows ASCII only. */
export const LABEL = 16;

/** Nodes in one row of a texture. Columns are always whole rows, so that a part of one is a rectangle to upload. */
export const ROW = 2048;

export class Columns {
  nodeCount = 0;
  edgeCount = 0;
  /** `x`, `y`, `width` and `height` for each node. */
  places = new Float32Array(0);
  nodeFlags = new Uint8Array(0);
  labels = new Uint8Array(0);
  /** The indices of the source and of the target for each edge. */
  ends = new Uint32Array(0);
  edgeFlags = new Uint8Array(0);

  /** Makes room, with some for later. What is there stays. */
  reserve(nodes: number, edges: number): void {
    if (nodes > this.nodeFlags.length) {
      const size = Math.ceil((nodes * 1.25) / ROW) * ROW;
      this.places = grown(this.places, size * 4, Float32Array);
      this.nodeFlags = grown(this.nodeFlags, size, Uint8Array);
      this.labels = grown(this.labels, size * LABEL, Uint8Array);
    }
    if (edges > this.edgeFlags.length) {
      const size = Math.ceil((edges * 1.25) / ROW) * ROW;
      this.ends = grown(this.ends, size * 2, Uint32Array);
      this.edgeFlags = grown(this.edgeFlags, size, Uint8Array);
    }
  }
}

function grown<T extends Float32Array | Uint8Array | Uint32Array>(old: T, size: number, type: new (size: number) => T) {
  const next = new type(size);
  next.set(old);
  return next;
}

/** A part of a column that has changed. `from` counts nodes or edges. */
export interface Block<T> {
  readonly from: number;
  readonly values: T;
}

/** What has changed since the last answer. The buffers are transferred and not copied a second time. */
export interface Patch {
  readonly nodeCount: number;
  readonly edgeCount: number;
  readonly places?: Block<Float32Array<ArrayBuffer>>;
  readonly nodeFlags?: Block<Uint8Array<ArrayBuffer>>;
  readonly labels?: Block<Uint8Array<ArrayBuffer>>;
  readonly ends?: Block<Uint32Array<ArrayBuffer>>;
  readonly edgeFlags?: Block<Uint8Array<ArrayBuffer>>;
  readonly selected: { readonly nodes: number; readonly edges: number };
}

/** The part of a column that has changed, as a range that only grows until somebody takes it. */
export class Range {
  from = Infinity;
  to = 0;

  add(from: number, to = from + 1): void {
    this.from = Math.min(this.from, from);
    this.to = Math.max(this.to, to);
  }

  take(): { from: number; to: number } | undefined {
    const { from, to } = this;
    this.from = Infinity;
    this.to = 0;
    return from < to ? { from, to } : undefined;
  }
}
