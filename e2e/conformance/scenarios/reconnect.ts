import type { Scenario } from '../scenario';

const scenario = (name: string, more: Omit<Scenario, 'name' | 'page'>): Scenario => ({
  name: `reconnect: ${name}`,
  page: 'reconnect',
  ...more,
});

export const reconnect: readonly Scenario[] = [
  scenario('the target to another node', {
    steps: [
      {
        kind: 'pointer',
        path: [
          { anchor: 'a-b', end: 'target' },
          { handle: 'c', type: 'target', id: 'in-2' },
        ],
      },
    ],
  }),
  scenario('the source to another node', {
    steps: [
      {
        kind: 'pointer',
        path: [
          { anchor: 'a-b', end: 'source' },
          { handle: 'd', type: 'source', id: 'out-2' },
        ],
      },
    ],
  }),
  scenario('back to where it was', {
    steps: [
      {
        kind: 'pointer',
        path: [{ anchor: 'a-b', end: 'target' }, { move: [-80, 90] }, { handle: 'b', type: 'target', id: 'in-1' }],
      },
    ],
  }),
  scenario('dropped on the pane', {
    steps: [{ kind: 'pointer', path: [{ anchor: 'a-b', end: 'target' }, { move: [-60, 280] }] }],
  }),
  scenario('to a handle of the same type', {
    steps: [
      {
        kind: 'pointer',
        path: [
          { anchor: 'a-b', end: 'target' },
          { handle: 'd', type: 'source', id: 'out-2' },
        ],
      },
    ],
  }),
  scenario('to where another edge is', {
    steps: [
      {
        kind: 'pointer',
        path: [
          { anchor: 'd-c', end: 'target' },
          { handle: 'b', type: 'target', id: 'in-1' },
        ],
      },
    ],
  }),
  scenario('where only one node is allowed', {
    settings: { rule: 'only-to-c' },
    steps: [
      {
        kind: 'pointer',
        path: [
          { anchor: 'a-b', end: 'target' },
          { handle: 'b', type: 'target', id: 'in-2' },
        ],
      },
      {
        kind: 'pointer',
        path: [
          { anchor: 'a-b', end: 'target' },
          { handle: 'c', type: 'target', id: 'in-2' },
        ],
      },
    ],
  }),
  scenario('a click on an anchor', {
    steps: [{ kind: 'pointer', path: [{ anchor: 'a-b', end: 'target' }] }],
  }),
  scenario('with a larger radius', {
    settings: { flow: { reconnectRadius: 25 } },
    steps: [
      {
        kind: 'pointer',
        path: [
          { anchor: 'a-b', end: 'target', by: [-15, 0] },
          { handle: 'c', type: 'target', id: 'in-2' },
        ],
      },
    ],
  }),
];
