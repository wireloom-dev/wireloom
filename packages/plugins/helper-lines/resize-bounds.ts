import {
  getAncestorIds,
  getNodeExtent,
  type Box,
  type InternalNode,
  type Rect,
  type ResizeModifierContext,
} from '@wireloom/kernel';
import type { FlowRuntime } from '@wireloom/primitives';
import { EPSILON, type Scene } from './align';
import { everywhere, nowhere, type ResizeBounds } from './resize-box';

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

/** The sides of a node that are not where the resize began. */
export function movingSides(rect: Readonly<Rect>, start: Readonly<Rect>): Scene['moving'] {
  const [now, before] = [boxOf(rect), boxOf(start)];
  const hasMoved = (side: keyof Box): boolean => Math.abs(now[side] - before[side]) > EPSILON;
  return { x: { start: hasMoved('x'), end: hasMoved('x2') }, y: { start: hasMoved('y'), end: hasMoved('y2') } };
}

/** Whether a rectangle is past the parent that grows with the node, which then has the size it needs. */
export function isGrowing(rect: Readonly<Rect>, parent: InternalNode | undefined): boolean {
  if (!parent) return false;
  const [own, outer] = [boxOf(rect), boxOf(rectOf(parent))];
  return own.x < outer.x || own.y < outer.y || own.x2 > outer.x2 || own.y2 > outer.y2;
}

/**
 * Where the sides may snap to. The resize would hold them there as well, but then a line behind a limit would hide
 * one before it.
 *
 * @param node - the node
 * @param parent - the parent that grows with it, if there is one
 * @param keepsRatio - whether width and height keep their ratio
 * @param runtime - the flow
 */
export function boundsOf(
  node: InternalNode,
  parent: InternalNode | undefined,
  { keepAspectRatio }: Pick<ResizeModifierContext, 'keepAspectRatio'>,
  { nodes, options }: Pick<FlowRuntime, 'nodes' | 'options'>,
): ResizeBounds {
  const [[x, y], [x2, y2]] = getNodeExtent(node, nodes.lookup(), options.get('nodeExtent')());
  const bound = nodes.children(node.id).flatMap((id) => {
    const child = nodes.internalNode(id);
    return child && (child.extent === 'parent' || child.expandParent) ? [boxOf(rectOf(child))] : [];
  });
  return {
    // To snap is no reason for a parent to grow.
    outer: narrow({ x, y, x2, y2 }, parent ? boxOf(rectOf(parent)) : everywhere),
    inner: bound.reduce(widen, nowhere),
    keepsRatio: keepAspectRatio,
  };
}

/** Whether a node is below another one. */
export const isBelow = (id: string, ancestors: { has(id: string): boolean }, nodes: FlowRuntime['nodes']): boolean =>
  getAncestorIds(id, nodes.lookup()).some((ancestor) => ancestors.has(ancestor));
