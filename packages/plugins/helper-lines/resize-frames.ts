import {
  getAncestorIds,
  getNodeExtent,
  type Box,
  type Dimensions,
  type InternalNode,
  type NodeChange,
  type NodeOrigin,
  type Rect,
  type TransactionChanges,
  type XYPosition,
} from '@wireloom/kernel';
import type { FlowRuntime } from '@wireloom/primitives';
import { EPSILON, type Scene } from './align';
import { everywhere, nowhere, type ResizeBounds } from './resize-box';

type Point = Readonly<XYPosition>;

/** What a frame of a resize asks: where the node goes. It answers with the box it may have. */
export type PlaceResized = (id: string, scene: Pick<Scene, 'box' | 'moving'>, bounds: ResizeBounds) => Readonly<Rect>;

const isSame = (a: number, b: number): boolean => Math.abs(a - b) <= EPSILON;
const isSamePoint = (a: Point, b: Point): boolean => isSame(a.x, b.x) && isSame(a.y, b.y);
const rectOf = ({ internals, measured }: InternalNode): Rect => ({
  ...internals.positionAbsolute,
  width: measured.width ?? 0,
  height: measured.height ?? 0,
});
const boxOf = ({ x, y, width, height }: Rect): Box => ({ x, y, x2: x + width, y2: y + height });

/** The part two areas share. */
const narrow = (a: Box, b: Box): Box => ({
  x: Math.max(a.x, b.x),
  y: Math.max(a.y, b.y),
  x2: Math.min(a.x2, b.x2),
  y2: Math.min(a.y2, b.y2),
});
/** The box around two areas. */
const widen = (a: Box, b: Box): Box => ({
  x: Math.min(a.x, b.x),
  y: Math.min(a.y, b.y),
  x2: Math.max(a.x2, b.x2),
  y2: Math.max(a.y2, b.y2),
});

/**
 * One resize, from its first frame to its last. The gesture computes each frame from the press and not from what
 * is on the screen, and tells only what is new since the frame before. So this remembers what the gesture wants,
 * and writes down what the node gets.
 */
export class ResizeFrames {
  private readonly start: Rect;
  private readonly origin: Readonly<NodeOrigin>;
  /** The position the gesture wants, relative to the parent. */
  private wanted: Point;
  /** The position that was written last. */
  private written: Point;
  /** Where the gesture wants the children, so that they stay where they are. */
  private readonly children: Map<string, Point>;
  /** How far the top left corner is from where the gesture wants it. */
  private shift: Point = { x: 0, y: 0 };
  /** The sides that have moved. */
  private readonly moving = { x: { start: false, end: false }, y: { start: false, end: false } };
  /** The size that was written last, once it was another one than the gesture wanted. */
  private size: Dimensions | undefined;

  private readonly nodes: FlowRuntime['nodes'];

  constructor(
    private readonly runtime: Pick<FlowRuntime, 'nodes' | 'options'>,
    private readonly node: InternalNode,
  ) {
    this.nodes = runtime.nodes;
    this.start = rectOf(node);
    this.origin = node.origin ?? runtime.options.get('nodeOrigin')();
    const corner = this.corner();
    this.wanted = this.written = {
      x: this.start.x - corner.x + this.origin[0] * this.start.width,
      y: this.start.y - corner.y + this.origin[1] * this.start.height,
    };
    this.children = new Map(
      this.nodes.children(node.id).flatMap((id): [string, Point][] => {
        const child = this.nodes.node(id);
        return child ? [[id, child.position]] : [];
      }),
    );
  }

  /** The last change says how large the node is, which the gesture does not know. */
  end(changes: TransactionChanges): TransactionChanges {
    const { size } = this;
    if (!size) return changes;
    const nodeChanges = changes.nodeChanges.map((change) =>
      change.type === 'dimensions' && change.id === this.node.id ? { ...change, dimensions: size } : change,
    );
    return { ...changes, nodeChanges };
  }

  /**
   * One frame.
   *
   * @param changes - what the gesture wants to write
   * @param size - the size in it
   * @param place - decides where the node goes
   */
  next(changes: TransactionChanges, size: Dimensions, place: PlaceResized): TransactionChanges {
    const { id, parentId } = this.node;
    const { origin, start, moving } = this;
    const isOwn = (change: NodeChange): boolean => change.id === id || this.children.has(change.id);
    let isMoved = false;
    for (const change of changes.nodeChanges) {
      if (change.type !== 'position' || !change.position || !isOwn(change)) continue;
      isMoved = true;
      if (change.id === id) this.wanted = change.position;
      else this.children.set(change.id, change.position);
    }

    const corner = this.corner();
    const box: Rect = {
      x: corner.x + this.wanted.x - origin[0] * size.width,
      y: corner.y + this.wanted.y - origin[1] * size.height,
      ...size,
    };
    moving.x.start ||= !isSame(box.x, start.x);
    moving.x.end ||= !isSame(box.x + box.width, start.x + start.width);
    moving.y.start ||= !isSame(box.y, start.y);
    moving.y.end ||= !isSame(box.y + box.height, start.y + start.height);
    // A parent that grows with the node has the size it needs for what the gesture wants.
    const isGrowing = changes.nodeChanges.some((change) => change.id === parentId);
    const placed = isGrowing ? box : place(id, { box, moving }, this.bounds(box));

    const shift = { x: placed.x - box.x, y: placed.y - box.y };
    const written = {
      x: this.wanted.x + shift.x + origin[0] * (placed.width - box.width),
      y: this.wanted.y + shift.y + origin[1] * (placed.height - box.height),
    };
    const isNode = isMoved || !isSamePoint(written, this.written);
    const isShifted = !isSamePoint(shift, this.shift);
    this.written = written;
    this.shift = shift;
    if (!this.size && isSame(placed.width, box.width) && isSame(placed.height, box.height)) return changes;

    const dimensions = (this.size = { width: placed.width, height: placed.height });
    const nodeChanges = changes.nodeChanges.flatMap((change): NodeChange[] => {
      if (!isOwn(change)) return [change];
      return change.id === id && change.type === 'dimensions' ? [{ ...change, dimensions }] : [];
    });
    if (isNode) nodeChanges.push({ id, type: 'position', position: written });
    if (isMoved || isShifted) {
      for (const [child, { x, y }] of this.children) {
        nodeChanges.push({ id: child, type: 'position', position: { x: x - shift.x, y: y - shift.y } });
      }
    }
    return { ...changes, nodeChanges };
  }

  private corner(): Point {
    const { parentId } = this.node;
    const parent = parentId === undefined ? undefined : this.nodes.geometry(parentId);
    return parent?.positionAbsolute ?? { x: 0, y: 0 };
  }

  private bounds(box: Rect): ResizeBounds {
    const { node, start, moving, nodes } = this;
    const nodeExtent = this.runtime.options.get('nodeExtent')();
    const [[x, y], [x2, y2]] = getNodeExtent(node, nodes.lookup(), nodeExtent);
    const parent = node.expandParent && node.parentId ? nodes.internalNode(node.parentId) : undefined;
    const bound = [...this.children.keys()].flatMap((id) => {
      const child = nodes.internalNode(id);
      return child && (child.extent === 'parent' || child.expandParent) ? [boxOf(rectOf(child))] : [];
    });
    const areBothMoving = (moving.x.start || moving.x.end) && (moving.y.start || moving.y.end);
    return {
      // To snap is no reason for a parent to grow.
      outer: narrow({ x, y, x2, y2 }, parent ? boxOf(rectOf(parent)) : everywhere),
      inner: bound.reduce(widen, nowhere),
      // The gesture does not say it. A ratio that is kept by chance is no harm.
      keepsRatio:
        areBothMoving &&
        Math.abs(box.width * start.height - box.height * start.width) <= EPSILON * start.width * start.height,
    };
  }
}

/** Whether a node is below another one. */
export const isBelow = (id: string, ancestors: { has(id: string): boolean }, nodes: FlowRuntime['nodes']): boolean =>
  getAncestorIds(id, nodes.lookup()).some((ancestor) => ancestors.has(ancestor));
