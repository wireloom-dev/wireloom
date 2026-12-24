import type { Scenario } from '../scenario';

const onMarquee = (name: string, more: Omit<Scenario, 'name' | 'page'>): Scenario => ({
  name: `marquee: ${name}`,
  page: 'marquee',
  ...more,
});
const onClicks = (name: string, more: Omit<Scenario, 'name' | 'page'>): Scenario => ({
  name: `selection: ${name}`,
  page: 'selection',
  ...more,
});

export const marquee: readonly Scenario[] = [
  onMarquee('around two nodes', {
    steps: [
      {
        kind: 'pointer',
        path: [
          { x: 180, y: 90 },
          { x: 600, y: 200 },
        ],
      },
    ],
  }),
  onMarquee('over a part, full', {
    settings: { flow: { selectionMode: 'full' } },
    steps: [
      {
        kind: 'pointer',
        path: [
          { x: 180, y: 90 },
          { x: 480, y: 360 },
        ],
        moves: 8,
      },
    ],
  }),
  onMarquee('over a part, partial', {
    settings: { flow: { selectionMode: 'partial' } },
    steps: [
      {
        kind: 'pointer',
        path: [
          { x: 180, y: 90 },
          { x: 480, y: 360 },
        ],
        moves: 8,
      },
    ],
  }),
  onMarquee('backwards and smaller again', {
    settings: { flow: { selectionMode: 'partial' } },
    steps: [
      {
        kind: 'pointer',
        path: [
          { x: 620, y: 420 },
          { x: 180, y: 90 },
          { x: 420, y: 250 },
        ],
        moves: 6,
      },
    ],
  }),
  onMarquee('with the key, over a node', {
    settings: { flow: { selectionOnDrag: false, panOnDrag: true } },
    steps: [{ kind: 'pointer', path: [{ node: 'a' }, { x: 600, y: 200 }], holding: ['Shift'] }],
  }),
  onMarquee('two after another', {
    steps: [
      {
        kind: 'pointer',
        path: [
          { x: 180, y: 90 },
          { x: 600, y: 200 },
        ],
      },
      {
        kind: 'pointer',
        path: [
          { x: 180, y: 260 },
          { x: 600, y: 400 },
        ],
      },
    ],
  }),
  onMarquee('the same twice', {
    steps: [
      {
        kind: 'pointer',
        path: [
          { x: 180, y: 90 },
          { x: 600, y: 200 },
        ],
        moves: 1,
      },
      {
        kind: 'pointer',
        path: [
          { x: 180, y: 90 },
          { x: 600, y: 200 },
        ],
        moves: 1,
      },
    ],
  }),
  onMarquee('into the border with the first movement', {
    steps: [
      {
        kind: 'pointer',
        path: [
          { x: 700, y: 560 },
          { x: 720, y: 630 },
        ],
        moves: 1,
        rest: 3,
        holding: ['Shift'],
      },
    ],
  }),
  onMarquee('after a small one', {
    steps: [
      { kind: 'pointer', path: [{ x: 111, y: 442 }, { move: [-1, -3] }], moves: 5 },
      { kind: 'pointer', path: [{ x: 849, y: 28 }, { move: [-3, 35] }], moves: 3 },
    ],
  }),
  onMarquee('and the menu of a node that cannot be dragged', {
    settings: { flow: { nodesDraggable: false } },
    steps: [{ kind: 'pointer', path: [{ node: 'a' }], button: 'right' }],
  }),
  onMarquee('during the transition of a double click', {
    steps: [
      { kind: 'pointer', path: [{ x: 650, y: 560 }], clicks: 2 },
      {
        kind: 'pointer',
        path: [
          { x: 650, y: 500 },
          { x: 720, y: 600 },
        ],
        holding: ['Shift'],
      },
    ],
  }),
  onMarquee('and a click on the pane', {
    steps: [
      {
        kind: 'pointer',
        path: [
          { x: 180, y: 90 },
          { x: 600, y: 200 },
        ],
      },
      { kind: 'pointer', path: [{ x: 100, y: 500 }] },
    ],
  }),
  onMarquee('and a pan with the middle button', {
    steps: [
      {
        kind: 'pointer',
        path: [
          { x: 180, y: 90 },
          { x: 600, y: 200 },
        ],
      },
      {
        kind: 'pointer',
        path: [
          { x: 700, y: 500 },
          { x: 640, y: 440 },
        ],
        button: 'middle',
      },
      {
        kind: 'pointer',
        path: [
          { x: 120, y: 200 },
          { x: 600, y: 400 },
        ],
      },
    ],
  }),
  onMarquee('a pan with the space key', {
    steps: [
      {
        kind: 'pointer',
        path: [
          { x: 700, y: 500 },
          { x: 640, y: 440 },
        ],
        holding: ['Space'],
      },
      {
        kind: 'pointer',
        path: [
          { x: 120, y: 40 },
          { x: 600, y: 200 },
        ],
      },
    ],
  }),
  onMarquee('auto-pan', {
    settings: { flow: { selectionMode: 'partial' } },
    steps: [
      {
        kind: 'pointer',
        path: [
          { x: 400, y: 60 },
          { x: 990, y: 300 },
        ],
        rest: 10,
      },
    ],
  }),
  onMarquee('nothing is selectable', {
    settings: { flow: { elementsSelectable: false } },
    steps: [
      {
        kind: 'pointer',
        path: [
          { x: 180, y: 90 },
          { x: 600, y: 200 },
        ],
      },
    ],
  }),
  onMarquee('less than the threshold', {
    settings: { flow: { paneDragThreshold: 20 } },
    steps: [{ kind: 'pointer', path: [{ x: 180, y: 90 }, { move: [8, 8] }] }],
  }),
];

export const selection: readonly Scenario[] = [
  onClicks('a click on a node', { steps: [{ kind: 'pointer', path: [{ node: 'a' }] }] }),
  onClicks('from node to node', {
    steps: [
      { kind: 'pointer', path: [{ node: 'a' }] },
      { kind: 'pointer', path: [{ node: 'b' }] },
    ],
  }),
  onClicks('several with the key, and one off again', {
    steps: [
      { kind: 'pointer', path: [{ node: 'a' }] },
      { kind: 'pointer', path: [{ node: 'b' }], holding: ['Control'] },
      { kind: 'pointer', path: [{ node: 'a' }], holding: ['Control'] },
    ],
  }),
  onClicks('an edge', { steps: [{ kind: 'pointer', path: [{ edge: 'a-c' }] }] }),
  onClicks('an edge and a node with the key', {
    steps: [
      { kind: 'pointer', path: [{ edge: 'a-c' }] },
      { kind: 'pointer', path: [{ node: 'b' }], holding: ['Control'] },
      { kind: 'pointer', path: [{ edge: 'a-c' }], holding: ['Control'] },
    ],
  }),
  onClicks('a node after an edge', {
    steps: [
      { kind: 'pointer', path: [{ edge: 'b-d' }] },
      { kind: 'pointer', path: [{ node: 'c' }] },
    ],
  }),
  onClicks('what is not selectable', {
    steps: [
      { kind: 'pointer', path: [{ node: 'a' }] },
      { kind: 'pointer', path: [{ node: 'off' }] },
      { kind: 'pointer', path: [{ edge: 'a-d' }] },
    ],
  }),
  onClicks('the pane', {
    steps: [
      { kind: 'pointer', path: [{ node: 'a' }] },
      { kind: 'pointer', path: [{ x: 100, y: 500 }] },
    ],
  }),
  onClicks('nothing is selectable', {
    settings: { flow: { elementsSelectable: false } },
    steps: [
      { kind: 'pointer', path: [{ node: 'a' }] },
      { kind: 'pointer', path: [{ edge: 'a-c' }] },
    ],
  }),
  onClicks('a click when a drag does not select', {
    settings: { flow: { selectNodesOnDrag: false } },
    steps: [{ kind: 'pointer', path: [{ node: 'a' }] }],
  }),
  onClicks('a double click on a node', { steps: [{ kind: 'pointer', path: [{ node: 'a' }], clicks: 2 }] }),
  onClicks('a double click on a node that cannot be dragged', {
    settings: { flow: { nodesDraggable: false } },
    steps: [{ kind: 'pointer', path: [{ node: 'a' }], clicks: 2 }],
  }),
  onClicks('a double click with the key', {
    steps: [{ kind: 'pointer', path: [{ node: 'a' }], clicks: 2, holding: ['Control'] }],
  }),
  onClicks('the middle button after a click', {
    steps: [
      { kind: 'pointer', path: [{ node: 'a' }] },
      { kind: 'pointer', path: [{ x: 100, y: 500 }], button: 'middle' },
    ],
  }),
  onClicks('context menus', {
    steps: [
      { kind: 'pointer', path: [{ node: 'a' }], button: 'right' },
      { kind: 'pointer', path: [{ edge: 'a-c' }], button: 'right' },
      { kind: 'pointer', path: [{ x: 100, y: 500 }], button: 'right' },
    ],
  }),
  onClicks('the pointer passes over nodes and edges', {
    steps: [
      { kind: 'pointer', path: [{ x: 120, y: 60 }, { node: 'a' }, { node: 'c' }, { x: 380, y: 480 }], clicks: 0 },
    ],
  }),
  onClicks('a press on a node that ends beside it', {
    settings: { flow: { nodeDragThreshold: 40 } },
    steps: [
      { kind: 'pointer', path: [{ node: 'a' }] },
      { kind: 'pointer', path: [{ node: 'b', by: [55, 0] }, { move: [20, 0] }] },
    ],
  }),
  onClicks('a drag that moves the node by no step of the grid', {
    settings: { flow: { snapToGrid: true, snapGrid: [40, 40] } },
    steps: [{ kind: 'pointer', path: [{ node: 'b' }, { move: [4, 3] }] }],
  }),
  onClicks('a drag with the multi-selection key that moves nothing', {
    settings: { flow: { snapToGrid: true, snapGrid: [40, 40] } },
    steps: [
      { kind: 'pointer', path: [{ node: 'a' }] },
      { kind: 'pointer', path: [{ node: 'b' }, { move: [4, 3] }], holding: ['Control'] },
      { kind: 'pointer', path: [{ node: 'a' }, { move: [4, 3] }], holding: ['Control'] },
      { kind: 'pointer', path: [{ x: 100, y: 500 }, { move: [30, 0] }, { move: [-30, 0] }] },
    ],
  }),
  onClicks('context menus while Space pans', {
    settings: { flow: { panOnDrag: [1, 2] } },
    steps: [
      { kind: 'pointer', path: [{ x: 100, y: 500 }], button: 'right' },
      { kind: 'pointer', path: [{ x: 100, y: 500 }], button: 'right', holding: ['Space'] },
    ],
  }),
  onClicks('selected nodes come to the front', {
    settings: { flow: { elevateNodesOnSelect: false } },
    steps: [
      { kind: 'pointer', path: [{ node: 'a' }] },
      { kind: 'options', settings: { flow: { elevateNodesOnSelect: true } } },
      { kind: 'pointer', path: [{ node: 'b' }] },
    ],
  }),
];
