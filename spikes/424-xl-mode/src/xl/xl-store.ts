import { computed, signal } from '@angular/core';
import { getBezierPath, getNearestPointOnPath, type XYPosition } from '@wireloom/kernel';
import { Columns, DELETED, LABEL, Range, SELECTED, type Block, type Patch } from './columns';
import type { DocumentPort } from './document-port';
import type { Answer, Box, Command } from './xl-document';

/**
 * What the page knows of the document: a copy of the columns, which the graphics card gets and which answers what is at
 * a point, at once. Everything else is asked for.
 */
export class XlStore {
  readonly columns = new Columns();
  /** The parts the graphics card does not have yet. */
  readonly changed = {
    places: new Range(),
    nodeFlags: new Range(),
    labels: new Range(),
    ends: new Range(),
    edgeFlags: new Range(),
  };
  /** Another number after each change. */
  readonly version = signal(0);
  /** How far the selected nodes are from their places while they are dragged. No column changes until the end. */
  readonly drag = signal<XYPosition>({ x: 0, y: 0 });
  readonly selected = signal({ nodes: 0, edges: 0 });
  readonly count = computed(() => (this.version(), this.columns.nodeCount));
  /** Milliseconds of the last command: in the document, and until the answer was in the page. */
  last = { inside: 0, whole: 0 };

  constructor(private readonly port: DocumentPort) {}

  async send(command: Command): Promise<Answer> {
    const from = performance.now();
    const answer = await this.port.send(command);
    this.take(answer.patch);
    this.last = { inside: answer.time, whole: performance.now() - from };
    return answer;
  }

  select(nodes: readonly number[], add = false): Promise<Answer> {
    return this.send({ do: 'select', nodes: Uint32Array.from(nodes), add });
  }

  /** The end of a drag. The offset goes in the moment the new places come, so that nothing jumps. */
  async drop(): Promise<void> {
    const { x, y } = this.drag();
    if (!x && !y) return;
    await this.send({ do: 'move', x, y });
    this.drag.update((now) => ({ x: now.x - x, y: now.y - y }));
  }

  isSelected(node: number): boolean {
    return ((this.columns.nodeFlags[node] ?? 0) & SELECTED) !== 0;
  }

  /** Where a node is now, a drag included. */
  place(node: number): Box {
    const { places } = this.columns;
    const { x, y } = this.isSelected(node) ? this.drag() : { x: 0, y: 0 };
    const at = node * 4;
    return {
      x: (places[at] ?? 0) + x,
      y: (places[at + 1] ?? 0) + y,
      width: places[at + 2] ?? 0,
      height: places[at + 3] ?? 0,
    };
  }

  /** The topmost node at a point. It looks at all of them: 0.1 ms for 100,000. */
  nodeAt({ x, y }: XYPosition): number | undefined {
    const { places, nodeFlags, nodeCount } = this.columns;
    for (let index = nodeCount - 1, at = index * 4; index >= 0; index--, at -= 4) {
      const left = places[at] ?? 0;
      const top = places[at + 1] ?? 0;
      if (x < left || y < top || x > left + (places[at + 2] ?? 0) || y > top + (places[at + 3] ?? 0)) continue;
      if (!((nodeFlags[index] ?? 0) & DELETED)) return index;
    }
    return undefined;
  }

  /** The nodes that are at least partly in a box. */
  nodesIn({ x, y, width, height }: Box): number[] {
    const { places, nodeFlags, nodeCount } = this.columns;
    const found: number[] = [];
    for (let index = 0, at = 0; index < nodeCount; index++, at += 4) {
      const left = places[at] ?? 0;
      const top = places[at + 1] ?? 0;
      if (left > x + width || top > y + height) continue;
      if (left + (places[at + 2] ?? 0) < x || top + (places[at + 3] ?? 0) < y) continue;
      if (!((nodeFlags[index] ?? 0) & DELETED)) found.push(index);
    }
    return found;
  }

  /** The topmost edge within a distance. Only edges whose box is there are asked for their path. */
  edgeAt(point: XYPosition, distance: number): number | undefined {
    const { ends, edgeFlags, edgeCount, places } = this.columns;
    for (let index = edgeCount - 1; index >= 0; index--) {
      if ((edgeFlags[index] ?? 0) & DELETED) continue;
      const source = (ends[index * 2] ?? 0) * 4;
      const target = (ends[index * 2 + 1] ?? 0) * 4;
      const sourceX = (places[source] ?? 0) + (places[source + 2] ?? 0) / 2;
      const targetX = (places[target] ?? 0) + (places[target + 2] ?? 0) / 2;
      if (point.x < Math.min(sourceX, targetX) - distance || point.x > Math.max(sourceX, targetX) + distance) continue;
      const sourceY = (places[source + 1] ?? 0) + (places[source + 3] ?? 0);
      const targetY = places[target + 1] ?? 0;
      // A curve that goes up first swings out by the control points.
      const swing = distance + 6.25 * Math.sqrt(Math.max(0, sourceY - targetY));
      if (point.y < Math.min(sourceY, targetY) - swing || point.y > Math.max(sourceY, targetY) + swing) continue;
      const [path] = getBezierPath({
        sourceX,
        sourceY,
        targetX,
        targetY,
        sourcePosition: 'bottom',
        targetPosition: 'top',
      });
      const nearest = getNearestPointOnPath(path, point);
      if (Math.hypot(nearest.x - point.x, nearest.y - point.y) <= distance) return index;
    }
    return undefined;
  }

  private take(patch: Patch): void {
    const { columns, changed } = this;
    columns.reserve(patch.nodeCount, patch.edgeCount);
    columns.nodeCount = patch.nodeCount;
    columns.edgeCount = patch.edgeCount;
    const write = <T extends Float32Array | Uint8Array | Uint32Array>(
      column: T,
      block: Block<T> | undefined,
      size: number,
      range: Range,
    ): boolean => {
      if (!block) return false;
      column.set(block.values, block.from * size);
      range.add(block.from, block.from + block.values.length / size);
      return true;
    };
    const hasChanged = [
      write<Float32Array>(columns.places, patch.places, 4, changed.places),
      write<Uint8Array>(columns.nodeFlags, patch.nodeFlags, 1, changed.nodeFlags),
      write<Uint8Array>(columns.labels, patch.labels, LABEL, changed.labels),
      write<Uint32Array>(columns.ends, patch.ends, 2, changed.ends),
      write<Uint8Array>(columns.edgeFlags, patch.edgeFlags, 1, changed.edgeFlags),
    ].some(Boolean);
    this.selected.set(patch.selected);
    if (hasChanged) this.version.update((version) => version + 1);
  }
}
