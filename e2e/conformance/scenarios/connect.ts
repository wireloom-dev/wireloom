import type { Scenario } from '../scenario';

const scenario = (name: string, more: Omit<Scenario, 'name' | 'page'>): Scenario => ({
  name: `connect: ${name}`,
  page: 'connect',
  ...more,
});
const out = (node: string, id = 'out-1') => ({ handle: node, type: 'source', id }) as const;
const into = (node: string, id = 'in-1') => ({ handle: node, type: 'target', id }) as const;

export const connect: readonly Scenario[] = [
  scenario('from a source to a target', { steps: [{ kind: 'pointer', path: [out('a', 'out-2'), into('c')] }] }),
  scenario('from a target to a source', { steps: [{ kind: 'pointer', path: [into('c', 'in-2'), out('d')] }] }),
  scenario('twice the same', { steps: [{ kind: 'pointer', path: [out('a'), into('b')] }] }),
  scenario('dropped on the pane', {
    steps: [{ kind: 'pointer', path: [out('a'), { x: 360, y: 420 }] }],
  }),
  scenario('dropped on a node', { steps: [{ kind: 'pointer', path: [out('d'), { node: 'c' }] }] }),
  scenario('dropped within the radius of a handle', {
    steps: [{ kind: 'pointer', path: [out('d'), { handle: 'c', type: 'target', id: 'in-1', by: [-14, -4] }] }],
  }),
  scenario('dropped beside a small radius', {
    settings: { flow: { connectionRadius: 5 } },
    steps: [{ kind: 'pointer', path: [out('d'), { handle: 'c', type: 'target', id: 'in-1', by: [-14, -4] }] }],
  }),
  scenario('dropped within a large radius', {
    settings: { flow: { connectionRadius: 80 } },
    steps: [
      { kind: 'pointer', path: [out('d'), { handle: 'c', type: 'target', id: 'in-1', by: [-60, 10] }], moves: 8 },
    ],
  }),
  scenario('source to source, strict', { steps: [{ kind: 'pointer', path: [out('a'), out('d')] }] }),
  scenario('source to source, loose', {
    settings: { flow: { connectionMode: 'loose' } },
    steps: [{ kind: 'pointer', path: [out('a'), out('d')] }],
  }),
  scenario('target to target, loose', {
    settings: { flow: { connectionMode: 'loose' } },
    steps: [{ kind: 'pointer', path: [into('b'), into('c', 'in-2')] }],
  }),
  scenario('to itself', { steps: [{ kind: 'pointer', path: [out('a'), into('a')] }] }),
  scenario('to itself, loose', {
    settings: { flow: { connectionMode: 'loose' } },
    steps: [{ kind: 'pointer', path: [out('a'), out('a', 'out-2')] }],
  }),
  scenario('where only one node is allowed', {
    settings: { rule: 'only-to-c' },
    steps: [
      { kind: 'pointer', path: [out('d'), into('b')] },
      { kind: 'pointer', path: [out('d'), into('c')] },
    ],
  }),
  scenario('where nothing is allowed', {
    settings: { rule: 'none' },
    steps: [{ kind: 'pointer', path: [out('d'), into('c')] }],
  }),
  scenario('to a node that is not connectable', {
    steps: [{ kind: 'pointer', path: [out('d'), { handle: 'off', type: 'target' }] }],
  }),
  scenario('with two clicks', {
    steps: [
      { kind: 'pointer', path: [out('d')] },
      { kind: 'pointer', path: [into('c')] },
    ],
  }),
  scenario('with two clicks, not allowed', {
    settings: { rule: 'only-to-c' },
    steps: [
      { kind: 'pointer', path: [out('d')] },
      { kind: 'pointer', path: [into('b')] },
    ],
  }),
  scenario('with two clicks on sources', {
    steps: [
      { kind: 'pointer', path: [out('d')] },
      { kind: 'pointer', path: [out('a')] },
    ],
  }),
  scenario('back to the handle it began at', {
    steps: [
      {
        kind: 'pointer',
        path: [
          { handle: 'a', type: 'source', id: 'out-2' },
          { move: [200, 150] },
          { handle: 'a', type: 'source', id: 'out-2' },
        ],
      },
      { kind: 'pointer', path: [{ x: 700, y: 560 }] },
    ],
  }),
  scenario('a click that is given up on the pane', {
    steps: [
      { kind: 'pointer', path: [out('d')] },
      { kind: 'pointer', path: [{ x: 340, y: 460 }] },
      { kind: 'pointer', path: [into('c')] },
    ],
  }),
  scenario('clicks do not connect', {
    settings: { flow: { connectOnClick: false } },
    steps: [
      { kind: 'pointer', path: [out('d')] },
      { kind: 'pointer', path: [into('c')] },
    ],
  }),
  scenario('after a threshold', {
    settings: { flow: { connectionDragThreshold: 20 } },
    steps: [
      { kind: 'pointer', path: [out('a'), { move: [8, 4] }] },
      { kind: 'pointer', path: [out('d'), into('c')], moves: 8 },
    ],
  }),
  scenario('nothing is connectable', {
    settings: { flow: { nodesConnectable: false } },
    steps: [{ kind: 'pointer', path: [out('d'), into('c')] }],
  }),
  scenario('auto-pan', {
    steps: [{ kind: 'pointer', path: [out('a'), { x: 700, y: 630 }], rest: 8 }],
  }),
  scenario('no auto-pan', {
    settings: { flow: { autoPanOnConnect: false } },
    steps: [{ kind: 'pointer', path: [out('a'), { x: 700, y: 630 }], rest: 4 }],
  }),
];
