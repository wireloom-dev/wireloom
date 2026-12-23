import { arbitraries, differential, edges as upstream, graph as upstreamGraph } from '@wireloom/oracle';
import * as fc from 'fast-check';
import { describe } from 'vitest';

import { getNodeDimensions, nodeToBox } from '../geometry/index.js';
import {
  ConnectionMode,
  errorMessages,
  MarkerType,
  type Connection,
  type EdgeBase,
  type EdgeMarkerType,
  type InternalNode,
  type NodeBase,
  type NodeGeometry,
} from '../model/index.js';
import * as kernel from './index.js';

// The path strings and every number are compared exactly.
const runs = 1000;
const maybe = <T>(arbitrary: fc.Arbitrary<T>): fc.Arbitrary<T | undefined> => fc.option(arbitrary, { nil: undefined });

// A coarse grid makes ends that are level, coincide or are closer than the offset likely.
const near = fc.integer({ min: -8, max: 8 }).map((step) => step * 5);
const coordinate = fc.oneof(near, arbitraries.coordinate());
const ends = { sourceX: coordinate, sourceY: coordinate, targetX: coordinate, targetY: coordinate };
const required: (keyof typeof ends)[] = ['sourceX', 'sourceY', 'targetX', 'targetY'];
const sides = { sourcePosition: arbitraries.sidePosition(), targetPosition: arbitraries.sidePosition() };

// The two packages declare the same shapes; upstream's are mutable and name its enum types.
type UpstreamNode = Parameters<typeof upstream.getHandlePosition>[0];
type UpstreamEdge = Parameters<typeof upstream.createMarkerIds>[0][number];
const asUpstream = (node: InternalNode<NodeBase>): UpstreamNode => node as unknown as UpstreamNode;

describe('paths against upstream', () => {
  differential('edges.kernel.getStraightPath', fc.record(ends), kernel.getStraightPath, upstream.getStraightPath, {
    runs,
  });
  differential('edges.kernel.getEdgeCenter', fc.record(ends), kernel.getEdgeCenter, upstream.getEdgeCenter, { runs });
  differential(
    'edges.kernel.getBezierEdgeCenter',
    fc.record({
      ...ends,
      sourceControlX: coordinate,
      sourceControlY: coordinate,
      targetControlX: coordinate,
      targetControlY: coordinate,
    }),
    kernel.getBezierEdgeCenter,
    upstream.getBezierEdgeCenter,
    { runs },
  );
  differential(
    'edges.kernel.getBezierPath',
    fc.record(
      { ...ends, ...sides, curvature: fc.double({ min: -1, max: 2, noNaN: true }) },
      { requiredKeys: required },
    ),
    kernel.getBezierPath,
    (params) => upstream.getBezierPath(params),
    { runs },
  );
  differential(
    'edges.kernel.getSimpleBezierPath',
    fc.record({ ...ends, ...sides }, { requiredKeys: required }),
    kernel.getSimpleBezierPath,
    (params) => upstream.getSimpleBezierPath(params),
    { runs },
  );
  const smoothStep = fc.record(
    {
      ...ends,
      ...sides,
      borderRadius: fc.oneof(fc.constant(0), fc.double({ min: 0, max: 100, noNaN: true })),
      centerX: coordinate,
      centerY: coordinate,
      offset: fc.oneof(fc.integer({ min: 0, max: 60 }), fc.double({ min: 0, max: 200, noNaN: true })),
      stepPosition: fc.oneof(fc.constantFrom(0, 1), fc.double({ min: 0, max: 1, noNaN: true })),
    },
    { requiredKeys: required },
  );
  differential(
    'edges.kernel.getSmoothStepPath',
    smoothStep,
    kernel.getSmoothStepPath,
    (params) => upstream.getSmoothStepPath(params),
    { runs: 10_000 },
  );
  differential('edges.kernel.step', smoothStep, kernel.edgePaths.step, (params) =>
    upstream.getSmoothStepPath({ ...params, borderRadius: 0 }),
  );
});

const internalNode = fc
  .record({
    node: arbitraries.nodes({ minLength: 1, maxLength: 1 }).map(([node]) => node as NodeBase),
    parentId: maybe(fc.constant('p')),
    positionAbsolute: arbitraries.position(),
    z: fc.integer({ min: -10, max: 2000 }),
    handleBounds: maybe(arbitraries.handleBounds('n0')),
  })
  .map(({ node, parentId, positionAbsolute, z, handleBounds }): InternalNode<NodeBase> => ({
    ...node,
    ...(parentId && { parentId }),
    measured: node.measured ?? {},
    internals: {
      positionAbsolute,
      z,
      userNode: node,
      isParent: false,
      // The generator types its handles with upstream's enum.
      ...(handleBounds && { handleBounds: handleBounds }),
    },
  }));

const geometryOf = (node: InternalNode<NodeBase>): NodeGeometry => ({
  positionAbsolute: node.internals.positionAbsolute,
  dimensions: getNodeDimensions(node),
  bounds: nodeToBox(node),
  z: node.internals.z,
  isParent: node.internals.isParent,
});
const handlesOf = (source: InternalNode<NodeBase>, target: InternalNode<NodeBase>) => ({
  ...(source.internals.handleBounds && { source: source.internals.handleBounds }),
  ...(target.internals.handleBounds && { target: target.internals.handleBounds }),
});

// Upstream takes the first width that is not 0 to decide whether a node is ready and the first one that is given to
// measure it. A geometry has one width, so a node with a width of 0 before another one is not comparable.
const comparable = internalNode.filter(
  (node) => getNodeDimensions(node).width > 0 === [node.measured.width, node.width, node.initialWidth].some(Boolean),
);
const handleId = fc.constantFrom(null, undefined, '', 'h0', 'h1', 'missing');

describe('end points against upstream', () => {
  differential(
    'edges.kernel.resolveEdgeEndpoints',
    fc.record({
      source: comparable,
      target: comparable,
      sourceHandle: handleId,
      targetHandle: handleId,
      connectionMode: fc.constantFrom(ConnectionMode.Strict, ConnectionMode.Loose),
    }),
    ({ source, target, sourceHandle = null, targetHandle = null, connectionMode }) => {
      const result = kernel.resolveEdgeEndpoints(
        { sourceHandle, targetHandle },
        geometryOf(source),
        geometryOf(target),
        handlesOf(source, target),
        connectionMode,
      );
      const errors = result.code
        ? [[result.code, errorMessages.error008(result.handleType, { id: 'e', sourceHandle, targetHandle })]]
        : [];
      return { endpoints: result.endpoints, errors };
    },
    ({ source, target, sourceHandle = null, targetHandle = null, connectionMode }) => {
      const errors: string[][] = [];
      const endpoints = upstream.getEdgePosition({
        id: 'e',
        sourceNode: asUpstream(source),
        targetNode: asUpstream(target),
        sourceHandle,
        targetHandle,
        connectionMode: connectionMode as unknown as Parameters<typeof upstream.getEdgePosition>[0]['connectionMode'],
        onError: (...error) => errors.push(error),
      });
      return { endpoints, errors };
    },
    { runs },
  );
  differential(
    'edges.kernel.getHandlePosition',
    fc.record({
      node: internalNode,
      handle: fc.option(arbitraries.handle('n0')),
      fallback: maybe(arbitraries.sidePosition()),
      center: maybe(fc.boolean()),
    }),
    ({ node, handle, fallback, center }) => kernel.getHandlePosition(geometryOf(node), handle, fallback, center),
    ({ node, handle, fallback, center }) => upstream.getHandlePosition(asUpstream(node), handle, fallback, center),
  );
});

describe('order and visibility against upstream', () => {
  differential(
    'edges.kernel.getElevatedEdgeZIndex',
    fc.record(
      {
        sourceNode: internalNode,
        targetNode: internalNode,
        selected: fc.boolean(),
        zIndex: fc.integer({ min: -10, max: 1000 }),
        elevateOnSelect: fc.boolean(),
        zIndexMode: fc.constantFrom('basic' as const, 'auto' as const, 'manual' as const),
      },
      { requiredKeys: ['sourceNode', 'targetNode'] },
    ),
    kernel.getElevatedEdgeZIndex,
    (params) =>
      upstreamGraph.getElevatedEdgeZIndex(
        params as unknown as Parameters<typeof upstreamGraph.getElevatedEdgeZIndex>[0],
      ),
    { runs },
  );
  differential(
    'edges.kernel.isEdgeVisible',
    fc.record({
      source: internalNode,
      target: internalNode,
      width: arbitraries.size(),
      height: arbitraries.size(),
      transform: arbitraries.transform(),
    }),
    ({ source, target, ...view }) =>
      kernel.isEdgeVisible({ source: geometryOf(source), target: geometryOf(target), ...view }),
    ({ source, target, ...view }) =>
      upstream.isEdgeVisible({ sourceNode: asUpstream(source), targetNode: asUpstream(target), ...view }),
    { runs },
  );
});

const nodeId = fc.constantFrom('a', 'b', '');
const connection: fc.Arbitrary<Connection> = fc.record({
  source: nodeId,
  target: nodeId,
  sourceHandle: fc.constantFrom(null, '', 'h0'),
  targetHandle: fc.constantFrom(null, '', 'h0'),
});
const edgeList = arbitraries.edges(['a', 'b'], { maxLength: 5 }) as fc.Arbitrary<EdgeBase[]>;
const getEdgeId = maybe(fc.constant('custom'));
type Call = { edges: EdgeBase[]; custom: string | undefined };
const optionsOf = ({ custom }: Call, errors: string[][]) => ({
  ...(custom && { getEdgeId: () => custom }),
  onError: (...error: string[]) => void errors.push(error),
});
const asEdges = (edges: EdgeBase[]): UpstreamEdge[] => edges;

describe('edge lists against upstream', () => {
  differential(
    'edges.kernel.getEdgeId',
    connection,
    (edge) => kernel.getEdgeId(edge),
    (edge) => upstreamGraph.getEdgeId(edge),
  );
  differential<Call & { edge: Connection | EdgeBase }>(
    'edges.kernel.addEdge',
    fc.record({
      edge: fc.oneof(
        connection,
        fc
          .record({ connection, id: fc.string(), animated: fc.boolean() })
          .map(({ connection: ends, ...own }): EdgeBase => ({ ...ends, ...own })),
      ),
      edges: edgeList,
      custom: getEdgeId,
    }),
    (call) => {
      const errors: string[][] = [];
      const list = kernel.addEdge(call.edge, call.edges, optionsOf(call, errors));
      return { list, errors, same: list === call.edges };
    },
    (call) => {
      const errors: string[][] = [];
      const list = upstreamGraph.addEdge(call.edge, asEdges(call.edges), optionsOf(call, errors));
      return { list, errors, same: list === asEdges(call.edges) };
    },
    { runs },
  );
  differential(
    'edges.kernel.reconnectEdge',
    fc.record({
      edges: edgeList,
      pick: fc.nat({ max: 5 }),
      connection,
      custom: getEdgeId,
      shouldReplaceId: maybe(fc.boolean()),
    }),
    (call) => {
      const errors: string[][] = [];
      const old = call.edges[call.pick] ?? { id: 'missing', source: 'a', target: 'b' };
      const replace = call.shouldReplaceId === undefined ? {} : { shouldReplaceId: call.shouldReplaceId };
      const list = kernel.reconnectEdge(old, call.connection, call.edges, { ...optionsOf(call, errors), ...replace });
      return { list, errors, same: list === call.edges };
    },
    (call) => {
      const errors: string[][] = [];
      const edges = asEdges(call.edges);
      const old = edges[call.pick] ?? { id: 'missing', source: 'a', target: 'b' };
      const replace = call.shouldReplaceId === undefined ? {} : { shouldReplaceId: call.shouldReplaceId };
      const list = upstreamGraph.reconnectEdge(old, call.connection, edges, { ...optionsOf(call, errors), ...replace });
      return { list, errors, same: list === edges };
    },
    { runs },
  );
});

const color = fc.constantFrom(null, '', 'red', '#ff0');
const marker: fc.Arbitrary<EdgeMarkerType> = fc.oneof(
  fc.constantFrom('', 'custom'),
  fc.record(
    {
      type: fc.constantFrom(MarkerType.Arrow, MarkerType.ArrowClosed),
      color,
      width: fc.integer({ min: 10, max: 12 }),
      height: fc.integer({ min: 10, max: 12 }),
      markerUnits: fc.constantFrom('strokeWidth', 'userSpaceOnUse'),
      orient: fc.constantFrom('auto', '90'),
      strokeWidth: fc.integer({ min: 1, max: 2 }),
    },
    { requiredKeys: ['type'] },
  ),
);
const flowId = maybe(fc.constantFrom(null, '', 'flow'));

describe('markers against upstream', () => {
  differential(
    'edges.kernel.getMarkerId',
    fc.record({ marker: maybe(marker), id: flowId }),
    (input) => kernel.getMarkerId(input.marker, input.id),
    (input) => upstream.getMarkerId(input.marker, input.id),
  );
  differential(
    'edges.kernel.createMarkerIds',
    fc.record({
      edges: fc.array(
        fc.record(
          {
            id: fc.constant('e'),
            source: fc.constant('a'),
            target: fc.constant('b'),
            markerStart: marker,
            markerEnd: marker,
          },
          { requiredKeys: ['id', 'source', 'target'] },
        ),
        { maxLength: 6 },
      ),
      options: fc.record(
        {
          id: fc.constantFrom(null, 'flow'),
          defaultColor: color,
          defaultMarkerStart: marker,
          defaultMarkerEnd: marker,
        },
        { requiredKeys: [] },
      ),
    }),
    ({ edges, options }) => kernel.createMarkerIds(edges, options),
    ({ edges, options }) => upstream.createMarkerIds(asEdges(edges), options),
    { runs },
  );
});
