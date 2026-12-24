import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import {
  ConnectionMode,
  MarkerType,
  Position,
  type Edge,
  type EdgeMarker,
  type HandleBounds,
  type NodeGeometry,
  type NodeHandleBounds,
  type Transform,
} from '../model/index.js';
import { checkProperty } from '../testing/property.js';
import {
  addEdge,
  createMarkerIds,
  describeMarker,
  edgePaths,
  getBezierPath,
  getEdgeId,
  getElevatedEdgeZIndex,
  getMarkerId,
  getSimpleBezierPath,
  getSmoothStepPath,
  getStraightPath,
  groupEdgesByZ,
  isEdgeVisible,
  reconnectEdge,
  resolveEdgeEndpoints,
  type EdgePathFn,
} from './index.js';

const ends = { sourceX: 0, sourceY: 0, targetX: 100, targetY: 60 };
const sideways = { ...ends, sourcePosition: Position.Right, targetPosition: Position.Left };

describe('path functions', () => {
  it('leave by the bottom and enter by the top with the default shape', () => {
    const sides = { sourcePosition: Position.Bottom, targetPosition: Position.Top };
    expect(getBezierPath(ends)).toEqual(getBezierPath({ ...ends, ...sides, curvature: 0.25 }));
    expect(getSimpleBezierPath(ends)).toEqual(getSimpleBezierPath({ ...ends, ...sides }));
    expect(getSmoothStepPath(ends)).toEqual(
      getSmoothStepPath({ ...ends, ...sides, borderRadius: 5, offset: 20, stepPosition: 0.5 }),
    );
  });

  it('return the path, the label position and the offsets', () => {
    expect(getStraightPath(ends)).toEqual(['M 0,0L 100,60', 50, 30, 50, 30]);
    expect(getBezierPath(sideways)).toEqual(['M0,0 C50,0 50,60 100,60', 50, 30, 50, 30]);
    expect(getSmoothStepPath(sideways)).toEqual(['M0 0L 45,0Q 50,0 50,5L 50,55Q 50,60 55,60L100 60', 50, 30, 50, 30]);
  });
});

describe('the registry of path functions', () => {
  it('has the built-in functions under their upstream type names', () => {
    expect(Object.keys(edgePaths).sort()).toEqual(['default', 'simplebezier', 'smoothstep', 'step', 'straight']);
    expect(edgePaths.default(sideways)).toEqual(getBezierPath(sideways));
    expect(edgePaths.straight(sideways)).toEqual(getStraightPath(sideways));
    expect(edgePaths.smoothstep(sideways)).toEqual(getSmoothStepPath(sideways));
    expect(edgePaths.simplebezier(sideways)).toEqual(getSimpleBezierPath(sideways));
  });

  it('ignores the points of an edge in the built-in types', () => {
    for (const path of Object.values(edgePaths)) {
      expect(path({ ...sideways, points: [{ x: 500, y: 500 }] })).toEqual(path(sideways));
    }
  });

  it('draws a step path as a smooth step path with a border radius of 0', () => {
    expect(edgePaths.step({ ...sideways, borderRadius: 9 })).toEqual(
      getSmoothStepPath({ ...sideways, borderRadius: 0 }),
    );
  });

  it('takes a custom function of the same type', () => {
    const elbow: EdgePathFn = ({ sourceX, sourceY, targetX, targetY }) => [
      `M${String(sourceX)},${String(sourceY)} L${String(targetX)},${String(targetY)}`,
      targetX,
      sourceY,
      0,
      0,
    ];
    const paths: Record<string, EdgePathFn> = { ...edgePaths, elbow };
    expect(paths['elbow']?.(sideways)).toEqual(['M0,0 L100,60', 100, 0, 0, 0]);
  });
});

const geometry = (x: number, y: number, width = 100, height = 40): NodeGeometry => ({
  positionAbsolute: { x, y },
  dimensions: { width, height },
  bounds: { x, y, x2: x + width, y2: y + height },
  z: 0,
  isParent: false,
});
const handle = (type: 'source' | 'target', position: Position, id: string | null = null): HandleBounds => ({
  id,
  nodeId: 'n',
  type,
  position,
  x: 0,
  y: 0,
  width: 10,
  height: 10,
});
const strict = ConnectionMode.Strict;

describe('resolveEdgeEndpoints', () => {
  const a: NodeHandleBounds = { source: [handle('source', Position.Right)], target: null };
  const b: NodeHandleBounds = {
    source: [handle('source', Position.Bottom, 'out')],
    target: [handle('target', Position.Left)],
  };

  it('returns the end points and the sides', () => {
    expect(resolveEdgeEndpoints({}, geometry(0, 0), geometry(200, 100), { source: a, target: b }, strict)).toEqual({
      endpoints: {
        sourceX: 10,
        sourceY: 5,
        targetX: 200,
        targetY: 105,
        sourcePosition: Position.Right,
        targetPosition: Position.Left,
      },
    });
  });

  it('names the handle that is missing, with error 008', () => {
    const resolve = (edge: { sourceHandle?: string; targetHandle?: string }, target = b) =>
      resolveEdgeEndpoints(edge, geometry(0, 0), geometry(200, 100), { source: a, target }, strict);
    expect(resolve({ sourceHandle: 'x' })).toEqual({
      endpoints: null,
      code: '008',
      handleType: 'source',
      handleId: 'x',
    });
    expect(resolve({ targetHandle: 'out' })).toEqual({
      endpoints: null,
      code: '008',
      handleType: 'target',
      handleId: 'out',
    });
    expect(resolve({}, { source: null, target: null })).toEqual({
      endpoints: null,
      code: '008',
      handleType: 'target',
      handleId: null,
    });
    const none = { source: { source: null, target: null }, target: b };
    expect(resolveEdgeEndpoints({}, geometry(0, 0), geometry(0, 0), none, strict)).toMatchObject({
      handleType: 'source',
    });
  });

  it('has neither end points nor an error while a node has no size or no handles', () => {
    const [ready, unsized] = [geometry(0, 0), geometry(0, 0, 0, 0)];
    const both = { source: a, target: b };
    expect(resolveEdgeEndpoints({}, unsized, ready, both, strict)).toEqual({ endpoints: null });
    expect(resolveEdgeEndpoints({}, ready, unsized, both, strict)).toEqual({ endpoints: null });
    expect(resolveEdgeEndpoints({}, ready, ready, { source: a }, strict)).toEqual({ endpoints: null });
    expect(resolveEdgeEndpoints({}, ready, ready, { target: b }, strict)).toEqual({ endpoints: null });
  });

  it('finds a source handle as the target in loose mode, after the target handles', () => {
    const resolve = (target: NodeHandleBounds, targetHandle: string | null) =>
      resolveEdgeEndpoints(
        { targetHandle },
        geometry(0, 0),
        geometry(200, 100),
        { source: a, target },
        ConnectionMode.Loose,
      );
    expect(resolve(b, 'out').endpoints?.targetPosition).toBe(Position.Bottom);
    expect(resolve(b, null).endpoints?.targetPosition).toBe(Position.Left);
    expect(resolve({ source: b.source, target: null }, null).endpoints?.targetPosition).toBe(Position.Bottom);
    expect(resolve({ source: null, target: b.target }, 'out').code).toBe('008');
  });
});

describe('order and visibility', () => {
  const node = (z: number, parentId?: string, selected = false) => ({
    internals: { z },
    selected,
    ...(parentId && { parentId }),
  });

  it('raises an edge above its selection and its nodes, except in manual mode', () => {
    const params = { sourceNode: node(3, 'p'), targetNode: node(1007, undefined, true), selected: true, zIndex: 2 };
    expect(getElevatedEdgeZIndex(params)).toBe(5);
    expect(getElevatedEdgeZIndex({ ...params, elevateOnSelect: true })).toBe(2009);
    expect(getElevatedEdgeZIndex({ ...params, elevateOnSelect: true, zIndexMode: 'manual' })).toBe(2);
    expect(getElevatedEdgeZIndex({ sourceNode: node(9), targetNode: node(9) })).toBe(0);
  });

  it('shows an edge whose box around both nodes touches the view', () => {
    const view = { width: 400, height: 300, transform: [0, 0, 1] as Transform };
    // Both nodes are outside, the edge crosses the view.
    expect(isEdgeVisible({ source: geometry(-200, 50), target: geometry(500, 50), ...view })).toBe(true);
    expect(isEdgeVisible({ source: geometry(500, 50), target: geometry(700, 50), ...view })).toBe(false);
    // Nodes without a size, one above the other.
    expect(isEdgeVisible({ source: geometry(10, 10, 0, 0), target: geometry(10, 10, 0, 0), ...view })).toBe(true);
  });

  it('groups edges by z from low to high and keeps their order', () => {
    const edges = [
      { id: 'a', z: 1000 },
      { id: 'b', z: 0 },
      { id: 'c', z: 1000 },
      { id: 'd', z: -1 },
      { id: 'e', z: 0 },
    ];
    expect(groupEdgesByZ(edges)).toEqual([
      { z: -1, ids: ['d'] },
      { z: 0, ids: ['b', 'e'] },
      { z: 1000, ids: ['a', 'c'] },
    ]);
    expect(groupEdgesByZ([])).toEqual([]);
  });
});

describe('addEdge', () => {
  const connection = { source: 'a', target: 'b', sourceHandle: 'x', targetHandle: null };

  it('makes an edge with the default id, or the one of the option', () => {
    expect(getEdgeId({ ...connection, targetHandle: 'y' })).toBe('xy-edge__ax-by');
    expect(addEdge(connection, [])).toEqual([{ id: 'xy-edge__ax-b', source: 'a', target: 'b', sourceHandle: 'x' }]);
    expect(addEdge(connection, [], { getEdgeId: () => 'mine' })[0]?.id).toBe('mine');
    expect(addEdge({ id: 'own', source: 'a', target: 'b' }, [])[0]?.id).toBe('own');
  });

  it('changes neither the list nor the edge it is given', () => {
    const edges: Edge[] = [];
    const given: Edge = Object.freeze({ id: 'e', ...connection, sourceHandle: null });
    expect(addEdge(given, edges)).toEqual([{ id: 'e', source: 'a', target: 'b' }]);
    expect(edges).toEqual([]);
  });

  it('ignores a connection that exists between the same handles', () => {
    const edges = addEdge(connection, []);
    expect(addEdge(connection, edges)).toBe(edges);
    expect(addEdge({ ...connection, sourceHandle: null }, edges)).toHaveLength(2);
    expect(addEdge({ ...connection, targetHandle: 'y' }, edges)).toHaveLength(2);
    expect(addEdge({ ...connection, target: 'c' }, edges)).toHaveLength(2);
  });

  it('reports error 006 for a missing source or target', () => {
    const errors: string[] = [];
    const onError = (code: string): void => void errors.push(code);
    const edges: Edge[] = [];
    expect(addEdge({ ...connection, source: '' }, edges, { onError })).toBe(edges);
    expect(addEdge({ ...connection, target: '' }, edges, { onError })).toBe(edges);
    expect(addEdge({ ...connection, target: '' }, edges)).toBe(edges);
    expect(errors).toEqual(['006', '006']);
  });
});

// The four cases of upstream's tests/playwright/e2e/reconnect-edge.spec.ts.
describe('reconnectEdge', () => {
  const oldEdge: Edge = { id: 'old-edge', source: 'a', target: 'b' };
  const connection = { source: 'a', target: 'c', sourceHandle: null, targetHandle: null };
  const ids = (edges: Edge[]): string[] => edges.map((edge) => edge.id);

  it('replaces the id when no options are passed', () => {
    expect(ids(reconnectEdge(oldEdge, connection, [oldEdge]))).toEqual(['xy-edge__a-c']);
  });

  it('keeps the id when shouldReplaceId is false', () => {
    const edges = reconnectEdge(oldEdge, connection, [oldEdge], { shouldReplaceId: false });
    expect(ids(edges)).toEqual(['old-edge']);
    expect(edges[0]).toMatchObject({ source: 'a', target: 'c' });
  });

  it('replaces the id with getEdgeId when shouldReplaceId is omitted', () => {
    const edges = reconnectEdge(oldEdge, connection, [oldEdge], {
      getEdgeId: ({ source, target }) => `custom-${source}-${target}`,
    });
    expect(ids(edges)).toEqual(['custom-a-c']);
  });

  it('replaces the id when only onError is passed', () => {
    expect(ids(reconnectEdge(oldEdge, connection, [oldEdge], { onError: () => undefined }))).toEqual(['xy-edge__a-c']);
  });

  it('reports error 006 for a missing end and 007 for an edge that is not in the list', () => {
    const errors: string[] = [];
    const onError = (code: string): void => void errors.push(code);
    const edges = [oldEdge];
    expect(reconnectEdge(oldEdge, { ...connection, source: '' }, edges, { onError })).toBe(edges);
    expect(reconnectEdge(oldEdge, { ...connection, target: '' }, edges, { onError })).toBe(edges);
    expect(reconnectEdge({ ...oldEdge, id: 'x' }, connection, edges, { onError })).toBe(edges);
    expect(reconnectEdge({ ...oldEdge, id: 'x' }, connection, edges)).toBe(edges);
    expect(reconnectEdge(oldEdge, { ...connection, target: '' }, edges)).toBe(edges);
    expect(errors).toEqual(['006', '006', '007']);
  });
});

describe('markers', () => {
  it('share an id when their fields are equal, in any order', () => {
    const id = 'flow__color=red&type=arrow';
    expect(getMarkerId({ type: 'arrow', color: 'red' }, 'flow')).toBe(id);
    expect(getMarkerId({ color: 'red', type: 'arrow' }, 'flow')).toBe(id);
    expect(getMarkerId('custom', 'flow')).toBe('custom');
    expect(getMarkerId(undefined)).toBe('');
  });

  it('are listed once, sorted by id, without the custom ones', () => {
    const edges: Edge[] = [
      { id: '1', source: 'a', target: 'b', markerEnd: { type: 'arrowclosed' } },
      { id: '2', source: 'a', target: 'b', markerStart: { type: 'arrow' }, markerEnd: { type: 'arrowclosed' } },
      { id: '3', source: 'a', target: 'b', markerEnd: 'custom' },
    ];
    expect(createMarkerIds(edges, { defaultColor: 'gray' })).toEqual([
      { id: 'type=arrow', type: 'arrow', color: 'gray' },
      { id: 'type=arrowclosed', type: 'arrowclosed', color: 'gray' },
    ]);
    expect(createMarkerIds(edges.slice(0, 1), {})).toEqual([{ id: 'type=arrowclosed', type: 'arrowclosed' }]);
  });

  it('are described as data, with the defaults of upstream filled in', () => {
    expect(describeMarker({ type: MarkerType.Arrow })).toEqual({
      points: [
        { x: -5, y: -4 },
        { x: 0, y: 0 },
        { x: -5, y: 4 },
      ],
      filled: false,
      viewBox: { x: -10, y: -10, width: 20, height: 20 },
      width: 12.5,
      height: 12.5,
      markerUnits: 'strokeWidth',
      orient: 'auto-start-reverse',
      strokeWidth: 1,
      color: 'none',
    });
    // The `points` attribute upstream writes.
    const closed = describeMarker({ type: MarkerType.ArrowClosed, color: 'red', width: 20, strokeWidth: 2 });
    expect(closed?.points.map(({ x, y }) => `${String(x)},${String(y)}`).join(' ')).toBe('-5,-4 0,0 -5,4 -5,-4');
    expect(closed).toMatchObject({ filled: true, color: 'red', width: 20, height: 12.5, strokeWidth: 2 });
    expect(structuredClone(closed)).toEqual(closed);
  });

  it('leave a colour that is null or empty to the theme', () => {
    expect(describeMarker({ type: 'arrow', color: null })?.color).toBeNull();
    expect(describeMarker({ type: 'arrow', color: '' })?.color).toBeNull();
  });

  it('have no description when the type is unknown', () =>
    checkProperty(
      fc.property(fc.constantFrom('circle', 'toString', '__proto__', ''), (type) => {
        expect(describeMarker({ type } as unknown as EdgeMarker)).toBeNull();
      }),
    ));
});
