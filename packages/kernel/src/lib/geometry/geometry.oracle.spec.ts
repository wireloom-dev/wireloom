import { arbitraries, differential, geometry as upstream, graph as upstreamGraph } from '@wireloom/oracle';
import * as fc from 'fast-check';
import { describe } from 'vitest';

import type { InternalNode, NodeBase } from '../model/index.js';
import * as kernel from './index.js';

// The tolerance of the brief. The operations have upstream's order, so the results are equal today;
// the tolerance leaves room to reorder them.
const options = { tolerance: 1e-9 };
const anyNumber = fc.double();
const maybe = <T>(arbitrary: fc.Arbitrary<T>): fc.Arbitrary<T | undefined> => fc.option(arbitrary, { nil: undefined });
const partialDimensions = fc.record({ width: arbitraries.size(), height: arbitraries.size() }, { requiredKeys: [] });

const userNode = arbitraries.nodes({ minLength: 1, maxLength: 1 }).map(([node]) => node as NodeBase);
const internalNode = fc
  .record({ node: userNode, positionAbsolute: arbitraries.position() })
  .map(({ node, positionAbsolute }): InternalNode<NodeBase> => ({
    ...node,
    measured: node.measured ?? {},
    internals: { positionAbsolute, z: 0, userNode: node, isParent: false },
  }));
const anyNode = fc.oneof(userNode, internalNode);
// Upstream declares a parameter without `undefined` or as a whole size and reads it with `?.`.
type PartialSize = { width: number; height: number };
// The two packages declare the same shape; upstream's is mutable and names its enum types.
type UpstreamNode = Parameters<typeof upstream.clampPositionToParent>[2];
const asUpstream = (node: NodeBase | InternalNode<NodeBase>): UpstreamNode => node as unknown as UpstreamNode;

const rects = fc.record({ a: arbitraries.rect(), b: arbitraries.rect() });
const boxes = fc.record({ a: arbitraries.box(), b: arbitraries.box() });
const nodeWithOrigin = fc.record({ node: anyNode, origin: maybe(arbitraries.nodeOrigin()) });
const anyValue = fc.oneof(fc.anything(), fc.double(), arbitraries.rect());

describe('geometry against upstream', () => {
  differential(
    'geometry.kernel.clamp',
    fc.record({ value: anyNumber, min: maybe(anyNumber), max: maybe(anyNumber) }),
    ({ value, min, max }) => kernel.clamp(value, min, max),
    ({ value, min, max }) => upstream.clamp(value, min, max),
    options,
  );
  differential(
    'geometry.kernel.clampPosition',
    fc.record({
      position: maybe(arbitraries.position()),
      extent: arbitraries.extent(),
      dimensions: maybe(partialDimensions),
    }),
    ({ position, extent, dimensions }) => kernel.clampPosition(position, extent, dimensions),
    ({ position, extent, dimensions }) => upstream.clampPosition(position, extent, dimensions as PartialSize),
    options,
  );
  differential(
    'geometry.kernel.clampPositionToParent',
    fc.record({ position: arbitraries.position(), dimensions: arbitraries.dimensions(), parent: internalNode }),
    ({ position, dimensions, parent }) => kernel.clampPositionToParent(position, dimensions, parent),
    ({ position, dimensions, parent }) => upstream.clampPositionToParent(position, dimensions, asUpstream(parent)),
    options,
  );
  differential(
    'geometry.kernel.snapPosition',
    fc.record({ position: arbitraries.position(), grid: maybe(arbitraries.snapGrid()) }),
    ({ position, grid }) => kernel.snapPosition(position, grid),
    ({ position, grid }) => upstream.snapPosition(position, grid),
    options,
  );
  differential('geometry.kernel.rectToBox', arbitraries.rect(), kernel.rectToBox, upstream.rectToBox, options);
  differential('geometry.kernel.boxToRect', arbitraries.box(), kernel.boxToRect, upstream.boxToRect, options);
  differential(
    'geometry.kernel.getBoundsOfBoxes',
    boxes,
    ({ a, b }) => kernel.getBoundsOfBoxes(a, b),
    ({ a, b }) => upstream.getBoundsOfBoxes(a, b),
    options,
  );
  differential(
    'geometry.kernel.getBoundsOfRects',
    rects,
    ({ a, b }) => kernel.getBoundsOfRects(a, b),
    ({ a, b }) => upstream.getBoundsOfRects(a, b),
    options,
  );
  differential(
    'geometry.kernel.getOverlappingArea',
    rects,
    ({ a, b }) => kernel.getOverlappingArea(a, b),
    ({ a, b }) => upstream.getOverlappingArea(a, b),
    options,
  );
  differential(
    'geometry.kernel.nodeToRect',
    nodeWithOrigin,
    ({ node, origin }) => kernel.nodeToRect(node, origin),
    ({ node, origin }) => upstream.nodeToRect(asUpstream(node), origin),
    options,
  );
  differential(
    'geometry.kernel.nodeToBox',
    nodeWithOrigin,
    ({ node, origin }) => kernel.nodeToBox(node, origin),
    ({ node, origin }) => upstream.nodeToBox(asUpstream(node), origin),
    options,
  );
  differential(
    'geometry.kernel.getNodeDimensions',
    anyNode,
    (node) => kernel.getNodeDimensions(node),
    (node) => upstream.getNodeDimensions(asUpstream(node)),
    options,
  );
  differential(
    'geometry.kernel.nodeHasDimensions',
    anyNode,
    (node) => kernel.nodeHasDimensions(node),
    (node) => upstream.nodeHasDimensions(asUpstream(node)),
  );
  differential(
    'geometry.kernel.getNodePositionWithOrigin',
    fc.record({ node: userNode, origin: maybe(arbitraries.nodeOrigin()) }),
    ({ node, origin }) => kernel.getNodePositionWithOrigin(node, origin),
    ({ node, origin }) => upstream.getNodePositionWithOrigin(asUpstream(node), origin),
    options,
  );
  differential(
    'geometry.kernel.evaluateAbsolutePosition',
    fc.record({
      position: arbitraries.position(),
      dimensions: maybe(partialDimensions),
      parent: internalNode,
      parentId: fc.constantFrom('n0', 'missing'),
      origin: arbitraries.nodeOrigin(),
    }),
    ({ position, dimensions, parent, parentId, origin }) =>
      kernel.evaluateAbsolutePosition(position, dimensions, parentId, new Map([[parent.id, parent]]), origin),
    ({ position, dimensions, parent, parentId, origin }) =>
      upstream.evaluateAbsolutePosition(
        position,
        dimensions,
        parentId,
        new Map([[parent.id, asUpstream(parent)]]),
        origin,
      ),
    options,
  );
  differential(
    'geometry.kernel.pointToRendererPoint',
    fc.record({
      point: arbitraries.position(),
      transform: arbitraries.transform(),
      snap: maybe(fc.boolean()),
      grid: maybe(arbitraries.snapGrid()),
    }),
    ({ point, transform, snap, grid }) => kernel.pointToRendererPoint(point, transform, snap, grid),
    ({ point, transform, snap, grid }) => upstream.pointToRendererPoint(point, transform, snap, grid),
    options,
  );
  differential(
    'geometry.kernel.rendererPointToPoint',
    fc.record({ point: arbitraries.position(), transform: arbitraries.transform() }),
    ({ point, transform }) => kernel.rendererPointToPoint(point, transform),
    ({ point, transform }) => upstream.rendererPointToPoint(point, transform),
    options,
  );
  differential(
    'geometry.kernel.isRectObject',
    fc.oneof(anyValue, fc.record({ x: anyValue, y: anyValue, width: anyValue, height: anyValue })),
    kernel.isRectObject,
    (value) => upstream.isRectObject(value),
  );
  differential('geometry.kernel.isNumeric', anyValue, kernel.isNumeric, (value) => upstream.isNumeric(value));
  differential(
    'geometry.kernel.isCoordinateExtent',
    fc.oneof(arbitraries.extent(), fc.constantFrom('parent' as const, null, undefined)),
    (extent) => kernel.isCoordinateExtent(extent),
    (extent) => upstream.isCoordinateExtent(extent),
  );
  const letters = fc.uniqueArray(fc.constantFrom('a', 'b', 'c'));
  differential(
    'geometry.kernel.areSetsEqual',
    fc.record({ a: letters, b: letters }),
    ({ a, b }) => kernel.areSetsEqual(new Set(a), new Set(b)),
    ({ a, b }) => upstreamGraph.areSetsEqual(new Set(a), new Set(b)),
  );
});
