import type { Scenario } from '../scenario';

const family =
  (prefix: string, page: Scenario['page']) =>
  (name: string, more: Omit<Scenario, 'name' | 'page'>): Scenario => ({ name: `${prefix}: ${name}`, page, ...more });
const scenario = family('viewport', 'viewport');
const onFit = family('fit view', 'fit-view');
const onMinimap = family('minimap', 'minimap');

const pane = { x: 700, y: 450 };

export const viewport: readonly Scenario[] = [
  scenario('a drag on the pane', {
    steps: [{ kind: 'pointer', path: [pane, { move: [-120, 60] }, { move: [30, 45] }] }],
  }),
  scenario('less than the threshold is a click', {
    settings: { flow: { paneDragThreshold: 15 } },
    steps: [{ kind: 'pointer', path: [pane, { move: [7, 5] }] }],
  }),
  scenario('no drag on the pane', {
    settings: { flow: { panOnDrag: false } },
    steps: [{ kind: 'pointer', path: [pane, { move: [-60, 60] }] }],
  }),
  scenario('a drag with the right button', {
    settings: { flow: { panOnDrag: [2] } },
    steps: [
      { kind: 'pointer', path: [pane, { move: [-60, 60] }] },
      { kind: 'pointer', path: [pane, { move: [-60, 60] }], button: 'right' },
      { kind: 'pointer', path: [pane], button: 'right' },
    ],
  }),
  scenario('the wheel zooms', {
    steps: [
      {
        kind: 'wheel',
        at: { x: 300, y: 200 },
        turns: [
          [0, -100],
          [0, -60],
          [0, 240],
        ],
      },
    ],
  }),
  scenario('the wheel stops at the limits', {
    settings: { flow: { minZoom: 0.8, maxZoom: 1.3 } },
    steps: [
      {
        kind: 'wheel',
        at: { x: 300, y: 200 },
        turns: [
          [0, -200],
          [0, -200],
          [0, -200],
        ],
      },
      {
        kind: 'wheel',
        at: { x: 600, y: 300 },
        turns: [
          [0, 200],
          [0, 200],
          [0, 300],
          [0, 300],
        ],
      },
    ],
  }),
  scenario('the wheel over a node', { steps: [{ kind: 'wheel', at: { node: 'a' }, turns: [[0, -120]] }] }),
  scenario('the wheel does not zoom', {
    settings: { flow: { zoomOnScroll: false } },
    steps: [{ kind: 'wheel', at: { x: 300, y: 200 }, turns: [[0, -100]] }],
  }),
  scenario('the wheel pans', {
    settings: { flow: { panOnScroll: true } },
    steps: [
      {
        kind: 'wheel',
        at: { x: 300, y: 200 },
        turns: [
          [0, 80],
          [40, -30],
          [-25, 0],
        ],
      },
    ],
  }),
  scenario('the wheel pans one way', {
    settings: { flow: { panOnScroll: true, panOnScrollMode: 'horizontal', panOnScrollSpeed: 1.2 } },
    steps: [
      { kind: 'wheel', at: { x: 300, y: 200 }, turns: [[30, 80]] },
      { kind: 'options', settings: { flow: { panOnScrollMode: 'vertical' } } },
      { kind: 'wheel', at: { x: 300, y: 200 }, turns: [[30, 80]] },
    ],
  }),
  scenario('the wheel pans sideways with Shift', {
    settings: { flow: { panOnScroll: true } },
    steps: [{ kind: 'wheel', at: { x: 300, y: 200 }, turns: [[0, 80]], holding: ['Shift'] }],
  }),
  scenario('the wheel zooms with the key while it pans', {
    settings: { flow: { panOnScroll: true } },
    steps: [
      {
        kind: 'wheel',
        at: { x: 300, y: 200 },
        turns: [
          [0, 80],
          [0, -120],
        ],
        holding: ['Control'],
      },
    ],
  }),
  scenario('a pinch on the touchpad', {
    steps: [
      {
        kind: 'wheel',
        at: { x: 400, y: 300 },
        turns: [
          [0, -12],
          [0, -8],
          [0, 15],
        ],
        pinch: true,
      },
    ],
  }),
  scenario('a pinch on the touchpad while the wheel pans', {
    settings: { flow: { panOnScroll: true } },
    steps: [
      {
        kind: 'wheel',
        at: { x: 400, y: 300 },
        turns: [
          [0, -12],
          [0, -8],
        ],
        pinch: true,
      },
    ],
  }),
  scenario('no pinch', {
    settings: { flow: { zoomOnPinch: false } },
    steps: [
      {
        kind: 'wheel',
        at: { x: 400, y: 300 },
        turns: [
          [0, -12],
          [0, -8],
        ],
        pinch: true,
      },
    ],
  }),
  scenario('two fingers spread', { steps: [{ kind: 'pinch', at: { x: 500, y: 450 }, from: 100, to: 180 }] }),
  scenario('two fingers spread, the first one on an edge', {
    steps: [{ kind: 'pinch', at: { edge: 'a-c', by: [40, 0] }, from: 80, to: 160 }],
  }),
  scenario('two fingers spread, the first one on a handle', {
    steps: [
      { kind: 'pinch', at: { handle: 'c', type: 'source', by: [60, 0] }, from: 120, to: 200 },
      { kind: 'pointer', path: [pane, { move: [-60, 40] }], clicks: 0 },
    ],
  }),
  scenario('two fingers, the second one on a node', {
    steps: [{ kind: 'pinch', at: { node: 'a', by: [-80, 0] }, from: 160, to: 200 }],
  }),
  scenario('two fingers spread and move', {
    steps: [{ kind: 'pinch', at: { x: 500, y: 450 }, from: 180, to: 120, by: [60, 40] }],
  }),
  scenario('a double click zooms', {
    steps: [
      { kind: 'pointer', path: [pane], clicks: 2 },
      { kind: 'wheel', at: pane, turns: [] },
    ],
  }),
  scenario('a press during the transition of a double click', {
    steps: [
      { kind: 'pointer', path: [{ x: 700, y: 500 }], clicks: 2 },
      { kind: 'pointer', path: [{ x: 700, y: 450 }] },
    ],
  }),
  scenario('a double click with Shift', {
    settings: { flow: { selectionKeyCode: null } },
    steps: [
      { kind: 'pointer', path: [pane], clicks: 2, holding: ['Shift'] },
      { kind: 'wheel', at: pane, turns: [] },
    ],
  }),
  scenario('a double click does not zoom', {
    settings: { flow: { zoomOnDoubleClick: false } },
    steps: [
      { kind: 'pointer', path: [pane], clicks: 2 },
      { kind: 'wheel', at: pane, turns: [] },
    ],
  }),
  scenario('a drag stops at the extent', {
    settings: {
      flow: {
        translateExtent: [
          [-100, -80],
          [1200, 900],
        ],
      },
    },
    steps: [
      { kind: 'pointer', path: [{ x: 500, y: 500 }, { move: [250, 60] }] },
      { kind: 'pointer', path: [{ x: 800, y: 550 }, { move: [-600, -500] }] },
      {
        kind: 'wheel',
        at: { x: 100, y: 100 },
        turns: [
          [0, 200],
          [0, 200],
        ],
      },
    ],
  }),
  scenario('the wheel pans to the extent', {
    settings: {
      flow: {
        panOnScroll: true,
        translateExtent: [
          [-50, -50],
          [1100, 700],
        ],
      },
    },
    steps: [
      {
        kind: 'wheel',
        at: { x: 300, y: 200 },
        turns: [
          [200, 200],
          [200, 200],
          [-900, -900],
        ],
      },
    ],
  }),
  scenario('limits change while the flow runs', {
    steps: [
      {
        kind: 'wheel',
        at: { x: 300, y: 200 },
        turns: [
          [0, -200],
          [0, -200],
        ],
      },
      { kind: 'options', settings: { flow: { maxZoom: 1.2 } } },
      {
        kind: 'wheel',
        at: { x: 300, y: 200 },
        turns: [
          [0, -100],
          [0, 100],
        ],
      },
    ],
  }),
  scenario('the window gets another size', {
    settings: {
      flow: {
        translateExtent: [
          [-100, -80],
          [1200, 900],
        ],
      },
    },
    steps: [
      { kind: 'viewport', width: 700, height: 500 },
      { kind: 'pointer', path: [{ x: 500, y: 450 }, { move: [-400, -300] }] },
    ],
  }),
  scenario('Space and a drag over a node', {
    steps: [{ kind: 'pointer', path: [{ node: 'a' }, { move: [50, 60] }], holding: ['Space'] }],
  }),
];

export const fitView: readonly Scenario[] = [
  onFit('at the start', { steps: [] }),
  onFit('at the start with a padding', { settings: { flow: { fitViewOptions: { padding: 0.4 } } }, steps: [] }),
  onFit('at the start with limits', {
    settings: { flow: { fitViewOptions: { minZoom: 0.7, maxZoom: 0.9 } } },
    steps: [],
  }),
  onFit('at the start for two nodes', {
    settings: { flow: { fitViewOptions: { nodes: [{ id: 'a' }, { id: 'c' }] } } },
    steps: [],
  }),
  onFit('at the start with hidden nodes', {
    settings: { flow: { minZoom: 0.1, fitViewOptions: { includeHiddenNodes: true } } },
    steps: [],
  }),
  onFit('the button after a pan', {
    steps: [
      { kind: 'pointer', path: [{ x: 600, y: 420 }, { move: [-200, 90] }] },
      { kind: 'pointer', path: [{ part: 'fitview' }] },
    ],
  }),
  onFit('the button in a smaller window', {
    steps: [
      { kind: 'viewport', width: 600, height: 420 },
      { kind: 'pointer', path: [{ part: 'fitview' }] },
    ],
  }),
  onFit('the button after a node moved', {
    steps: [
      { kind: 'pointer', path: [{ node: 'c' }, { move: [120, -160] }] },
      { kind: 'pointer', path: [{ part: 'fitview' }] },
    ],
  }),
  onFit('the zoom buttons', {
    steps: [
      { kind: 'pointer', path: [{ part: 'zoomin' }] },
      { kind: 'pointer', path: [{ part: 'zoomin' }] },
      { kind: 'pointer', path: [{ part: 'zoomout' }] },
    ],
  }),
];

export const minimap: readonly Scenario[] = [
  onMinimap('a drag pans', {
    steps: [{ kind: 'pointer', path: [{ part: 'minimap' }, { move: [20, 12] }, { move: [-35, 5] }] }],
  }),
  onMinimap('a drag the other way', {
    settings: { minimap: { inversePan: true } },
    steps: [{ kind: 'pointer', path: [{ part: 'minimap' }, { move: [20, 12] }] }],
  }),
  onMinimap('a drag when it is not pannable', {
    settings: { minimap: { pannable: false } },
    steps: [{ kind: 'pointer', path: [{ part: 'minimap' }, { move: [20, 12] }] }],
  }),
  onMinimap('a drag stops at the extent', {
    settings: {
      flow: {
        translateExtent: [
          [-50, -50],
          [1100, 760],
        ],
      },
    },
    steps: [{ kind: 'pointer', path: [{ part: 'minimap' }, { move: [50, 30] }, { move: [-90, -60] }] }],
  }),
  onMinimap('the wheel zooms', {
    steps: [
      {
        kind: 'wheel',
        at: { part: 'minimap' },
        turns: [
          [0, -100],
          [0, 180],
        ],
      },
    ],
  }),
  onMinimap('the wheel zooms in larger steps', {
    settings: { minimap: { zoomStep: 5 }, flow: { maxZoom: 1.5 } },
    steps: [
      {
        kind: 'wheel',
        at: { part: 'minimap' },
        turns: [
          [0, -100],
          [0, -100],
          [0, -100],
        ],
      },
    ],
  }),
  onMinimap('the wheel when it is not zoomable', {
    settings: { minimap: { zoomable: false } },
    steps: [{ kind: 'wheel', at: { part: 'minimap' }, turns: [[0, -100]] }],
  }),
];
