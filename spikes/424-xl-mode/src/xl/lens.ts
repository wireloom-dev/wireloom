import { signal, untracked } from '@angular/core';
import type { Node, Rect } from '@wireloom/kernel';
import { DELETED } from './columns';
import type { XlStore } from './xl-store';

/** The zoom from which the nodes in view are real elements. */
export const NEAR = 0.5;
/** Nodes that get their elements in one frame. The others are pictures until it is their turn. */
const PER_FRAME = 8;
/** More nodes than this are never real at once, however small they are. */
const MOST = 400;

const contains = (outer: Rect, inner: Rect): boolean =>
  outer.x <= inner.x &&
  outer.y <= inner.y &&
  outer.x + outer.width >= inner.x + inner.width &&
  outer.y + outer.height >= inner.y + inner.height;

/**
 * The part of the graph that is real nodes in a real `<wire-loom>`: what is in view, when the zoom is large enough to
 * use it. The flow edits them as always, and what it says goes to the document.
 */
export class Lens {
  /** Both ways: the flow writes what it changes into it. */
  readonly nodes = signal<Node[]>([]);
  private readonly indices = new Map<string, number>();
  private readonly details = new Map<number, Node>();
  private window: Rect | undefined;
  private wanted: readonly number[] = [];
  private seen = -1;
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor(
    private readonly store: XlStore,
    /** Without it every node in the window gets its element at once. */
    private readonly isSliced: boolean,
  ) {}

  indexOf(id: string): number | undefined {
    return this.indices.get(id);
  }

  /** Call it when the viewport or the document has changed. */
  update(view: Rect, zoom: number): void {
    const version = untracked(this.store.version);
    if (zoom < NEAR) {
      if (this.window) this.close();
      return;
    }
    const isNew = version !== this.seen;
    if (!isNew && this.window && contains(this.window, view)) return;
    this.seen = version;
    const margin = 100 / zoom;
    if (!this.window || !contains(this.window, view)) {
      this.window = {
        x: view.x - margin,
        y: view.y - margin,
        width: view.width + 2 * margin,
        height: view.height + 2 * margin,
      };
    }
    this.wanted = this.store.nodesIn(this.window).slice(0, MOST);
    const unknown = this.wanted.filter((index) => !this.details.has(index));
    if (unknown.length) {
      void this.store.send({ do: 'details', nodes: Uint32Array.from(unknown) }).then(({ nodes = [] }) => {
        for (const { index, node } of nodes) {
          this.details.set(index, node);
          this.indices.set(node.id, index);
        }
        this.fill();
      });
    }
    this.fill();
  }

  private close(): void {
    this.window = undefined;
    this.wanted = [];
    clearTimeout(this.timer);
    this.timer = undefined;
    if (untracked(this.nodes).length) this.nodes.set([]);
  }

  /** Brings the array to what is wanted, a few new nodes at a time. */
  private fill(): void {
    const { store } = this;
    const present = new Map(untracked(this.nodes).map((node) => [this.indices.get(node.id), node]));
    const { x, y } = untracked(store.drag);
    const isDragging = x !== 0 || y !== 0;
    let left = this.isSliced ? PER_FRAME : Infinity;
    let isChanged = false;
    let isMissing = false;
    const next: Node[] = [];
    for (const index of this.wanted) {
      if ((store.columns.nodeFlags[index] ?? 0) & DELETED) continue;
      const node = present.get(index);
      const selected = store.isSelected(index);
      const place = store.place(index);
      if (node) {
        // The flow has moved it itself, up to the last bits of a number that the columns do not keep.
        const isThere =
          isDragging || (Math.abs(node.position.x - place.x) < 0.01 && Math.abs(node.position.y - place.y) < 0.01);
        const isSame = isThere && (node.selected ?? false) === selected;
        next.push(isSame ? node : { ...node, selected, ...(isThere ? {} : { position: { x: place.x, y: place.y } }) });
        isChanged ||= !isSame;
        continue;
      }
      const detail = this.details.get(index);
      if (!detail) continue;
      if (left-- <= 0) {
        isMissing = true;
        continue;
      }
      isChanged = true;
      next.push({ ...detail, position: { x: place.x, y: place.y }, selected });
    }
    if (isChanged || next.length !== present.size) this.nodes.set(next);
    clearTimeout(this.timer);
    // After the frame that shows the ones of now.
    this.timer = isMissing ? setTimeout(() => requestAnimationFrame(() => this.fill())) : undefined;
  }
}
