import type { Scenario } from '../scenario';

const scenario = (name: string, more: Omit<Scenario, 'name' | 'page'>): Scenario => ({
  name: `keyboard: ${name}`,
  page: 'keyboard',
  ...more,
});

export const keyboard: readonly Scenario[] = [
  scenario('arrow keys move the selected node', {
    steps: [
      { kind: 'pointer', path: [{ node: 'a' }] },
      { kind: 'keys', press: ['ArrowRight', 'ArrowDown', 'Shift+ArrowLeft', 'ArrowUp'] },
    ],
  }),
  scenario('arrow keys on the grid', {
    settings: { flow: { snapToGrid: true, snapGrid: [25, 25] } },
    steps: [
      { kind: 'pointer', path: [{ node: 'a' }] },
      { kind: 'keys', press: ['ArrowRight', 'ArrowDown'] },
    ],
  }),
  scenario('arrow keys stop at the parent', {
    steps: [
      { kind: 'pointer', path: [{ node: 'in' }] },
      { kind: 'keys', press: ['Shift+ArrowLeft', 'Shift+ArrowLeft', 'Shift+ArrowDown'] },
    ],
  }),
  scenario('arrow keys move several nodes', {
    steps: [
      { kind: 'pointer', path: [{ node: 'a' }] },
      { kind: 'pointer', path: [{ node: 'b' }], holding: ['Control'] },
      { kind: 'keys', press: ['ArrowRight', 'Shift+ArrowDown'] },
    ],
  }),
  scenario('arrow keys move the box around a selection', {
    steps: [
      {
        kind: 'pointer',
        path: [
          { x: 180, y: 90 },
          { x: 600, y: 200 },
        ],
        holding: ['Shift'],
      },
      { kind: 'keys', press: ['ArrowRight', 'ArrowDown'] },
    ],
  }),
  scenario('arrow keys do nothing without a selection', {
    steps: [{ kind: 'keys', press: ['Tab', 'ArrowRight'] }],
  }),
  scenario('arrow keys do nothing when nodes are not draggable', {
    settings: { flow: { nodesDraggable: false } },
    steps: [
      { kind: 'pointer', path: [{ node: 'a' }] },
      { kind: 'keys', press: ['ArrowRight'] },
    ],
  }),
  scenario('without keyboard accessibility', {
    settings: { flow: { disableKeyboardA11y: true } },
    steps: [
      { kind: 'pointer', path: [{ node: 'a' }] },
      { kind: 'keys', press: ['ArrowRight', 'Escape'] },
    ],
  }),
  scenario('Tab, Enter and Escape', {
    steps: [{ kind: 'keys', press: ['Tab', 'Enter', 'Tab', 'Space', 'Escape'] }],
  }),
  scenario('Tab to an edge', {
    steps: [{ kind: 'keys', press: ['Shift+Tab', 'Shift+Tab', 'Shift+Tab', 'Shift+Tab', 'Enter'] }],
  }),
  scenario('Escape on a node that is not selected', { steps: [{ kind: 'keys', press: ['Tab', 'Escape'] }] }),
  scenario('Tab to a node outside of the window', {
    settings: { flow: { defaultViewport: { x: 0, y: -400, zoom: 1 } } },
    steps: [{ kind: 'keys', press: ['Tab', 'Tab'] }],
  }),
  scenario('Tab to a child outside of the window', {
    settings: { flow: { defaultViewport: { x: -900, y: 0, zoom: 1 } } },
    steps: [{ kind: 'keys', press: ['Shift+Tab', 'Shift+Tab'] }],
  }),
  scenario('Tab without the pan to the node', {
    settings: { flow: { defaultViewport: { x: 0, y: -400, zoom: 1 }, autoPanOnNodeFocus: false } },
    steps: [{ kind: 'keys', press: ['Tab'] }],
  }),
  scenario('Tab without focusable nodes', {
    settings: { flow: { nodesFocusable: false } },
    steps: [{ kind: 'keys', press: ['Tab', 'Enter'] }],
  }),
  scenario('Backspace deletes a node and its edges', {
    steps: [
      { kind: 'pointer', path: [{ node: 'a' }] },
      { kind: 'keys', press: ['Backspace'] },
    ],
  }),
  scenario('Backspace deletes an edge', {
    steps: [
      { kind: 'pointer', path: [{ edge: 'a-c' }] },
      { kind: 'keys', press: ['Backspace'] },
    ],
  }),
  scenario('Backspace deletes a parent with its child', {
    steps: [
      { kind: 'pointer', path: [{ node: 'g', by: [80, 50] }] },
      { kind: 'keys', press: ['Backspace'] },
    ],
  }),
  scenario('Backspace leaves what cannot be deleted', {
    steps: [
      { kind: 'pointer', path: [{ node: 'kept' }] },
      { kind: 'keys', press: ['Backspace'] },
      { kind: 'pointer', path: [{ node: 'c' }] },
      { kind: 'keys', press: ['Backspace'] },
    ],
  }),
  scenario('another key deletes', {
    settings: { flow: { deleteKeyCode: ['Delete', 'Control+d'] } },
    steps: [
      { kind: 'pointer', path: [{ node: 'a' }] },
      { kind: 'keys', press: ['Backspace', 'Control+d'] },
      { kind: 'pointer', path: [{ node: 'b' }] },
      { kind: 'keys', press: ['Delete'] },
    ],
  }),
  scenario('no key deletes', {
    settings: { flow: { deleteKeyCode: null } },
    steps: [
      { kind: 'pointer', path: [{ node: 'a' }] },
      { kind: 'keys', press: ['Backspace'] },
    ],
  }),
  scenario('Backspace deletes what a marquee selected', {
    steps: [
      {
        kind: 'pointer',
        path: [
          { x: 180, y: 90 },
          { x: 600, y: 200 },
        ],
        holding: ['Shift'],
      },
      { kind: 'keys', press: ['Backspace'] },
    ],
  }),
  scenario('another key selects several', {
    settings: { flow: { multiSelectionKeyCode: 's' } },
    steps: [
      { kind: 'pointer', path: [{ node: 'a' }] },
      { kind: 'pointer', path: [{ node: 'b' }], holding: ['s'] },
    ],
  }),
];
