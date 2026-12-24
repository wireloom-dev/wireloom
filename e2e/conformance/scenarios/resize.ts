import type { Scenario } from '../scenario';

const scenario = (name: string, more: Omit<Scenario, 'name' | 'page'>): Scenario => ({
  name: `resize: ${name}`,
  page: 'resize',
  ...more,
});

export const resize: readonly Scenario[] = [
  scenario('at the bottom right corner', {
    steps: [
      { kind: 'pointer', path: [{ resize: 'a', control: '.bottom.right' }, { move: [50, 30] }, { move: [-20, 10] }] },
    ],
  }),
  scenario('at the top left corner', {
    steps: [{ kind: 'pointer', path: [{ resize: 'a', control: '.top.left' }, { move: [-30, -25] }] }],
  }),
  scenario('at a side', {
    steps: [
      { kind: 'pointer', path: [{ resize: 'a', control: '.right.line', by: [0, 12] }, { move: [40, 30] }] },
      { kind: 'pointer', path: [{ resize: 'a', control: '.top.line', by: [20, 0] }, { move: [10, -22] }] },
    ],
  }),
  scenario('within limits', {
    settings: { resizer: { minWidth: 120, maxWidth: 200, minHeight: 60, maxHeight: 100 } },
    steps: [
      {
        kind: 'pointer',
        path: [{ resize: 'a', control: '.bottom.right' }, { move: [90, 70] }, { move: [-180, -140] }],
      },
      { kind: 'pointer', path: [{ resize: 'a', control: '.top.left' }, { move: [90, 70] }] },
    ],
  }),
  scenario('with the ratio kept', {
    settings: { resizer: { keepAspectRatio: true } },
    steps: [
      { kind: 'pointer', path: [{ resize: 'a', control: '.bottom.right' }, { move: [40, 5] }] },
      { kind: 'pointer', path: [{ resize: 'a', control: '.top.left' }, { move: [-10, -30] }] },
      { kind: 'pointer', path: [{ resize: 'a', control: '.right.line', by: [0, 12] }, { move: [32, 0] }] },
    ],
  }),
  scenario('on the grid', {
    settings: { flow: { snapToGrid: true, snapGrid: [20, 20] } },
    steps: [{ kind: 'pointer', path: [{ resize: 'a', control: '.bottom.right' }, { move: [47, 33] }], moves: 6 }],
  }),
  scenario('in a zoomed viewport', {
    settings: { flow: { defaultViewport: { x: 20, y: 10, zoom: 0.8 } } },
    steps: [{ kind: 'pointer', path: [{ resize: 'a', control: '.bottom.right' }, { move: [40, 32] }] }],
  }),
  scenario('a parent with children', {
    steps: [
      { kind: 'pointer', path: [{ resize: 'g', control: '.top.left' }, { move: [20, 15] }] },
      { kind: 'pointer', path: [{ resize: 'g', control: '.bottom.right' }, { move: [-200, -120] }] },
    ],
  }),
  scenario('a child inside its parent', {
    steps: [{ kind: 'pointer', path: [{ resize: 'in', control: '.bottom.right' }, { move: [250, 220] }] }],
  }),
  scenario('a child that expands its parent', {
    steps: [
      { kind: 'pointer', path: [{ resize: 'grow', control: '.bottom.right' }, { move: [90, 80] }] },
      { kind: 'pointer', path: [{ resize: 'grow', control: '.top.left' }, { move: [-190, -160] }] },
    ],
  }),
  scenario('a node with its origin in the middle', {
    steps: [
      { kind: 'pointer', path: [{ resize: 'mid', control: '.bottom.right' }, { move: [40, 20] }] },
      { kind: 'pointer', path: [{ resize: 'mid', control: '.top.left' }, { move: [-20, -10] }] },
    ],
  }),
  scenario('a press that changes nothing', {
    steps: [{ kind: 'pointer', path: [{ resize: 'a', control: '.bottom.right' }] }],
  }),
  scenario('in steps of a part of a pixel', {
    settings: { resizer: { keepAspectRatio: true } },
    steps: [{ kind: 'pointer', path: [{ resize: 'mid', control: '.bottom.left' }, { move: [-13, 4] }], moves: 5 }],
  }),
];
