import type { Call } from '../../../apps/reference/src/shared/calls';
import type { Scenario, Step } from '../scenario';

/** The application calls the instance. The page has a node and an edge that cannot be deleted, and a group. */
const scenario = (name: string, more: Omit<Scenario, 'name' | 'page'>): Scenario => ({
  name: `methods: ${name}`,
  page: 'keyboard',
  ...more,
});
const calls = (...list: readonly Call[]): Step[] => list.map((call) => ({ kind: 'call', call }));

export const methods: readonly Scenario[] = [
  scenario('setViewport', {
    steps: calls(
      { method: 'setViewport', args: [{ x: 40, y: -30, zoom: 1.5 }] },
      { method: 'setViewport', args: [{ x: -100, y: 20, zoom: 0.75 }, { duration: 200 }] },
    ),
  }),
  scenario('setViewport beyond the limits', {
    settings: {
      flow: {
        maxZoom: 1.5,
        translateExtent: [
          [-200, -200],
          [1200, 900],
        ],
      },
    },
    steps: calls(
      { method: 'setViewport', args: [{ x: 10, y: 10, zoom: 4 }] },
      { method: 'setViewport', args: [{ x: 5000, y: 0, zoom: 1 }] },
    ),
  }),
  scenario('setCenter', {
    steps: calls(
      { method: 'setCenter', args: [500, 220, { zoom: 1 }] },
      { method: 'setCenter', args: [260, 140, { zoom: 0.8, duration: 200 }] },
      // Without a zoom it is the largest one.
      { method: 'setCenter', args: [260, 140] },
    ),
  }),
  scenario('zoomTo', {
    steps: calls(
      { method: 'zoomTo', args: [1.4] },
      { method: 'zoomTo', args: [0.7, { duration: 200 }] },
      { method: 'zoomTo', args: [9] },
    ),
  }),
  scenario('fitBounds', {
    steps: calls(
      { method: 'fitBounds', args: [{ x: 200, y: 120, width: 360, height: 220 }] },
      {
        method: 'fitBounds',
        args: [
          { x: 100, y: 0, width: 900, height: 300 },
          { padding: 0.3, duration: 200 },
        ],
      },
    ),
  }),
  scenario('fitView with options', {
    steps: calls(
      { method: 'fitView', args: [] },
      { method: 'fitView', args: [{ nodes: [{ id: 'a' }, { id: 'c' }], padding: 0.4 }] },
      { method: 'fitView', args: [{ nodes: [{ id: 'g' }], maxZoom: 1.2, duration: 200 }] },
      { method: 'fitView', args: [{ minZoom: 1.6 }] },
    ),
  }),
  scenario('fitView to a node that has just moved', {
    steps: calls(
      { method: 'updateNode', args: ['b', { position: { x: 1500, y: 900 } }] },
      { method: 'fitView', args: [] },
    ),
  }),
  scenario('deleteElements', {
    steps: calls(
      { method: 'deleteElements', args: [{ nodes: [{ id: 'a' }] }] },
      { method: 'deleteElements', args: [{ edges: [{ id: 'b-d' }, { id: 'c-d' }] }] },
      { method: 'deleteElements', args: [{ nodes: [{ id: 'kept' }, { id: 'nobody' }] }] },
      { method: 'deleteElements', args: [{ nodes: [{ id: 'g' }] }] },
    ),
  }),
  scenario('deleteElements of what is selected', {
    steps: [
      { kind: 'pointer', path: [{ node: 'c' }] },
      ...calls({ method: 'deleteElements', args: [{ nodes: [{ id: 'c' }], edges: [{ id: 'b-d' }] }] }),
    ],
  }),
  scenario('getIntersectingNodes', {
    steps: calls(
      { method: 'getIntersectingNodes', args: [{ x: 250, y: 100, width: 250, height: 100 }] },
      { method: 'getIntersectingNodes', args: [{ x: 250, y: 100, width: 350, height: 100 }, false] },
      { method: 'getIntersectingNodes', args: [{ id: 'g' }] },
      { method: 'getIntersectingNodes', args: [{ id: 'in' }, false] },
      { method: 'updateNode', args: ['a', { position: { x: 400, y: 130 } }] },
      { method: 'getIntersectingNodes', args: [{ id: 'a' }] },
    ),
  }),
  scenario('updateNode', {
    steps: calls(
      { method: 'updateNode', args: ['a', { position: { x: 260, y: 200 } }] },
      { method: 'getNode', args: ['a'] },
      // A child stays with its parent.
      { method: 'updateNode', args: ['g', { position: { x: 600, y: 300 } }] },
      { method: 'updateNode', args: ['in', { position: { x: 500, y: 500 } }] },
      { method: 'updateNode', args: ['b', { hidden: true }] },
      { method: 'updateNode', args: ['nobody', { hidden: true }] },
    ),
  }),
  scenario('updateNodeData', {
    steps: calls(
      { method: 'updateNodeData', args: ['a', { color: 'red' }] },
      { method: 'getNode', args: ['a'] },
      { method: 'updateNodeData', args: ['a', { label: 'new' }, { replace: true }] },
      { method: 'getNode', args: ['a'] },
      { method: 'updateNodeData', args: ['nobody', { label: 'new' }] },
      { method: 'getNode', args: ['nobody'] },
    ),
  }),
  scenario('updateNode between two drags', {
    steps: [
      { kind: 'pointer', path: [{ node: 'a' }, { move: [60, 40] }] },
      ...calls({ method: 'updateNode', args: ['a', { position: { x: 200, y: 120 } }] }),
      { kind: 'pointer', path: [{ node: 'a' }, { move: [60, 40] }] },
    ],
  }),
];
