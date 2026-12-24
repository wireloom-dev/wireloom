import type { Scenario } from '../scenario';

const scenario = (name: string, more: Omit<Scenario, 'name' | 'page'>): Scenario => ({
  name: `drag: ${name}`,
  page: 'drag',
  ...more,
});

export const drag: readonly Scenario[] = [
  scenario('one node', {
    steps: [{ kind: 'pointer', path: [{ node: 'a' }, { move: [70, 40] }, { move: [-30, 25] }] }],
  }),
  scenario('less than the threshold is a click', {
    settings: { flow: { nodeDragThreshold: 10 } },
    steps: [{ kind: 'pointer', path: [{ node: 'a' }, { move: [6, 4] }] }],
  }),
  scenario('no threshold', {
    settings: { flow: { nodeDragThreshold: 0 } },
    steps: [
      { kind: 'pointer', path: [{ node: 'a' }, { move: [30, 10] }] },
      { kind: 'pointer', path: [{ node: 'b' }] },
    ],
  }),
  scenario('a node that is not draggable pans', {
    steps: [{ kind: 'pointer', path: [{ node: 'c' }, { move: [50, 20] }] }],
  }),
  scenario('no node is draggable', {
    settings: { flow: { nodesDraggable: false } },
    steps: [{ kind: 'pointer', path: [{ node: 'a' }, { move: [50, 20] }] }],
  }),
  scenario('without selecting', {
    settings: { flow: { selectNodesOnDrag: false } },
    steps: [
      { kind: 'pointer', path: [{ node: 'b' }] },
      { kind: 'pointer', path: [{ node: 'a' }, { move: [40, 40] }] },
    ],
  }),
  scenario('in a zoomed viewport', {
    settings: { flow: { defaultViewport: { x: 60, y: 30, zoom: 0.75 } } },
    steps: [{ kind: 'pointer', path: [{ node: 'a' }, { move: [61, 47] }] }],
  }),
  scenario('several nodes', {
    steps: [
      { kind: 'pointer', path: [{ node: 'a' }] },
      { kind: 'pointer', path: [{ node: 'b' }], holding: ['Control'] },
      { kind: 'pointer', path: [{ node: 'a' }, { move: [35, 60] }] },
    ],
  }),
  scenario('the box around a selection', {
    steps: [
      {
        kind: 'pointer',
        path: [
          { x: 180, y: 90 },
          { x: 580, y: 180 },
        ],
        holding: ['Shift'],
      },
      { kind: 'pointer', path: [{ part: 'selection' }, { move: [40, 50] }] },
    ],
  }),
  scenario('a node beside the selection', {
    steps: [
      { kind: 'pointer', path: [{ node: 'a' }] },
      { kind: 'pointer', path: [{ node: 'b' }, { move: [20, 30] }] },
    ],
  }),
  scenario('on the grid', {
    settings: { flow: { snapToGrid: true, snapGrid: [25, 20] } },
    steps: [{ kind: 'pointer', path: [{ node: 'a' }, { move: [63, 38] }, { move: [21, -52] }], moves: 6 }],
  }),
  scenario('several nodes on the grid', {
    settings: { flow: { snapToGrid: true, snapGrid: [30, 30] } },
    steps: [
      { kind: 'pointer', path: [{ node: 'a' }] },
      { kind: 'pointer', path: [{ node: 'box' }], holding: ['Control'] },
      { kind: 'pointer', path: [{ node: 'a' }, { move: [47, 71] }], moves: 6 },
    ],
  }),
  scenario('the grid changes while the flow runs', {
    steps: [
      { kind: 'options', settings: { flow: { snapToGrid: true, snapGrid: [40, 40] } } },
      { kind: 'pointer', path: [{ node: 'a' }, { move: [50, 50] }] },
      { kind: 'options', settings: { flow: { snapToGrid: false } } },
      { kind: 'pointer', path: [{ node: 'a' }, { move: [13, 17] }] },
    ],
  }),
  scenario('inside the extent of the flow', {
    settings: {
      flow: {
        nodeExtent: [
          [100, 60],
          [640, 480],
        ],
      },
    },
    steps: [{ kind: 'pointer', path: [{ node: 'a' }, { move: [-150, -90] }, { move: [40, 60] }] }],
  }),
  scenario('several nodes inside the extent of the flow', {
    settings: {
      flow: {
        nodeExtent: [
          [100, 60],
          [640, 480],
        ],
      },
    },
    steps: [
      { kind: 'pointer', path: [{ node: 'a' }] },
      { kind: 'pointer', path: [{ node: 'b' }], holding: ['Control'] },
      { kind: 'pointer', path: [{ node: 'a' }, { move: [150, 30] }] },
    ],
  }),
  scenario('inside its own extent', {
    steps: [{ kind: 'pointer', path: [{ node: 'box' }, { move: [130, -80] }, { move: [-300, 40] }] }],
  }),
  scenario('inside its parent', {
    steps: [{ kind: 'pointer', path: [{ node: 'in' }, { move: [-60, -50] }, { move: [240, 200] }] }],
  }),
  scenario('a parent with its children', {
    steps: [{ kind: 'pointer', path: [{ node: 'g', by: [-100, 70] }, { move: [-45, 30] }] }],
  }),
  scenario('expands its parent to the right', {
    steps: [{ kind: 'pointer', path: [{ node: 'grow' }, { move: [90, 70] }, { move: [-60, -10] }] }],
  }),
  scenario('expands its parent to the left', {
    steps: [{ kind: 'pointer', path: [{ node: 'grow' }, { move: [-140, -130] }] }],
  }),
  scenario('auto-pan', {
    steps: [{ kind: 'pointer', path: [{ node: 'a' }, { x: 960, y: 300 }, { x: 990, y: 300 }], rest: 12 }],
  }),
  scenario('auto-pan at another speed and zoom', {
    settings: { flow: { autoPanSpeed: 40, defaultViewport: { x: 0, y: 0, zoom: 0.5 } } },
    steps: [{ kind: 'pointer', path: [{ node: 'a' }, { x: 30, y: 20 }], rest: 8 }],
  }),
  scenario('a press at the border that moves away from it', {
    settings: { flow: { defaultViewport: { x: 0, y: 480, zoom: 1 } } },
    steps: [{ kind: 'pointer', path: [{ node: 'a' }, { move: [0, -20] }, { move: [0, -80] }], moves: 1 }],
  }),
  scenario('auto-pan up to the end of the canvas', {
    settings: {
      flow: {
        translateExtent: [
          [0, 0],
          [1040, 640],
        ],
      },
    },
    steps: [{ kind: 'pointer', path: [{ node: 'a' }, { x: 960, y: 300 }, { x: 990, y: 300 }], rest: 12 }],
  }),
  scenario('no auto-pan', {
    settings: { flow: { autoPanOnNodeDrag: false } },
    steps: [{ kind: 'pointer', path: [{ node: 'a' }, { x: 990, y: 300 }], rest: 5 }],
  }),
  scenario('auto-pan of a node that must stay in its extent', {
    steps: [{ kind: 'pointer', path: [{ node: 'box' }, { x: 990, y: 440 }], rest: 6 }],
  }),
  scenario('with another origin', {
    settings: { flow: { nodeOrigin: [0.5, 0.5], snapToGrid: true, snapGrid: [20, 20] } },
    steps: [{ kind: 'pointer', path: [{ node: 'a' }, { move: [33, 48] }] }],
  }),
  scenario('with the right button', {
    steps: [{ kind: 'pointer', path: [{ node: 'a' }, { move: [40, 20] }], button: 'right' }],
  }),
];
