/** The upstream generic-test fixtures (xyflow, MIT) as spike models, plus the environment pages. */
import type { FlowEdge, FlowNode, FlowOptions, Viewport } from '../flow/model';

export interface Fixture {
  nodes: FlowNode[];
  edges?: FlowEdge[];
  options?: Partial<FlowOptions>;
  viewport?: Viewport;
  fitView?: boolean;
}

const node = (id: string, x: number, y: number, more: Partial<FlowNode> = {}): FlowNode => ({ id, position: { x, y }, ...more });
const edge = (id: string, source: string, target: string): FlowEdge => ({ id, source, target });

const three = [node('1', 0, 0, { type: 'input' }), node('2', -100, 100), node('3', 100, 100)];
const twoEdges = [edge('first-edge', '1', '2'), edge('second-edge', '1', '3')];
const clickConnect: Fixture = {
  fitView: true,
  nodes: [node('1', 0, 0, { type: 'input', label: 'Source' }), node('2', 0, 150, { label: 'Target' })],
};

export const FIXTURES: Record<string, Fixture> = {
  '/tests/generic/nodes/general': {
    fitView: true,
    options: { deleteKey: 'd', multiSelectionKeys: ['s'], nodeDragThreshold: 0 },
    nodes: [
      node('Node-1', 0, 0, { type: 'input', className: 'playwright-test-class-123', background: 'red' }),
      node('Node-2', -100, 100, { type: 'output' }),
      node('Node-3', 100, 100),
      node('Node-4', 0, 200, { type: 'output' }),
      node('drag-handle', 200, 0, { content: 'handle', dragHandle: '.custom-drag-handle' }),
      node('notConnectable', 0, 300, { type: 'output', connectable: false }),
      node('notDraggable', 0, 400, { draggable: false }),
      node('notSelectable', 0, 500, { selectable: false }),
      node('notDeletable', 0, 600, { deletable: false }),
      node('hidden', 0, 700, { hidden: true }),
    ],
    edges: [edge('1-2', 'Node-1', 'Node-2'), edge('1-3', 'Node-1', 'Node-3')],
  },
  '/tests/generic/nodes/auto-pan': { nodes: [node('dragged', 100, 100), node('remaining', 350, 250)] },
  '/tests/generic/pane/general': { fitView: true, options: { minZoom: 0.25, maxZoom: 4 }, nodes: three, edges: twoEdges },
  '/tests/generic/pane/non-defaults': {
    options: {
      panOnScroll: true,
      panOnDrag: [1, 2],
      selectionOnDrag: true,
      autoPanOnConnect: false,
      autoPanOnNodeDrag: false,
    },
    viewport: { x: 1.23, y: 9.87, zoom: 1.234 },
    nodes: three,
    edges: twoEdges,
  },
  '/tests/generic/pane/activation-keys': {
    fitView: true,
    options: { zoomOnScroll: false, panOnDrag: [1], panActivationKey: 'Control' },
    nodes: three,
    edges: twoEdges,
  },
  '/tests/generic/pane/click-connect': clickConnect,
  '/tests/generic/pane/click-connect-selection': { ...clickConnect, options: { panOnDrag: false, selectionOnDrag: true } },
  '/env/inputs': { nodes: [node('a', 100, 100, { content: 'inputs' }), node('b', 400, 300)] },
};

export const environment = (): Fixture => ({
  nodes: [node('a', 100, 80, { type: 'input' }), node('b', 100, 250), node('c', 350, 80)],
});

export const many = (count: number): Fixture => ({
  nodes: Array.from({ length: count }, (_, i) => node(`n${i}`, (i % 100) * 170, Math.floor(i / 100) * 60)),
});
