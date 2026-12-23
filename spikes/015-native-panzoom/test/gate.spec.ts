/** One test per row of upstream's gating: `filter.ts` and the two wheel handlers of `eventhandler.ts`. */
import { describe, expect, it } from 'vitest';
import { gate, type GateOptions, type GateSample, type GateState, type GateTarget, type Verdict } from '../math/gate';
import { defaultOptions } from '../engine/panzoom';

const samples: Record<GateSample['type'], GateSample> = {
  wheel: { type: 'wheel', button: 0, ctrlKey: false, touches: 0 },
  mousedown: { type: 'mousedown', button: 0, ctrlKey: false, touches: 0 },
  touchstart: { type: 'touchstart', button: 0, ctrlKey: false, touches: 1 },
  dblclick: { type: 'dblclick', button: 0, ctrlKey: false, touches: 0 },
};

interface Case {
  sample?: Partial<GateSample>;
  target?: Partial<GateTarget>;
  options?: Partial<GateOptions>;
  state?: Partial<GateState>;
}
type Row = [name: string, type: GateSample['type'], expected: Verdict, given: Case];

const off = { panOnDrag: false, zoomOnScroll: false, panOnScroll: false, zoomOnDoubleClick: false, zoomOnPinch: false };
const node = { nodeLike: true, noPan: true };

const rows: Row[] = [
  ['defaults: wheel', 'wheel', 'accept', {}],
  ['defaults: mouse', 'mousedown', 'accept', {}],
  ['defaults: touch', 'touchstart', 'accept', {}],
  ['defaults: double click', 'dblclick', 'accept', {}],
  ['middle button on a node pans when panOnDrag is true', 'mousedown', 'accept', { sample: { button: 1 }, target: node }],
  ['middle button on a node pans when panOnDrag lists 1', 'mousedown', 'accept', { sample: { button: 1 }, target: node, options: { panOnDrag: [1] } }],
  ['middle button on a node does not when panOnDrag lacks 1', 'mousedown', 'ignore', { sample: { button: 1 }, target: node, options: { panOnDrag: [2] } }],
  ['middle button on a node pans even during a selection', 'mousedown', 'accept', { sample: { button: 1 }, target: node, state: { userSelectionActive: true } }],
  ['everything off', 'mousedown', 'ignore', { options: off }],
  ['selection active: mouse', 'mousedown', 'ignore', { state: { userSelectionActive: true } }],
  ['selection active: wheel is swallowed', 'wheel', 'prevent', { state: { userSelectionActive: true } }],
  ['connecting: no drag', 'mousedown', 'ignore', { state: { connectionInProgress: true } }],
  ['connecting: no touch', 'touchstart', 'ignore', { state: { connectionInProgress: true } }],
  ['connecting: wheel works', 'wheel', 'accept', { state: { connectionInProgress: true } }],
  ['nowheel: wheel scrolls the page', 'wheel', 'ignore', { target: { noWheel: true } }],
  ['nowheel: pinch does not zoom the page', 'wheel', 'prevent', { sample: { ctrlKey: true }, target: { noWheel: true } }],
  ['nowheel: drag works', 'mousedown', 'accept', { target: { noWheel: true } }],
  ['nopan: drag', 'mousedown', 'ignore', { target: { noPan: true } }],
  ['nopan: touch', 'touchstart', 'ignore', { target: { noPan: true } }],
  ['nopan: double click', 'dblclick', 'ignore', { target: { noPan: true } }],
  ['nopan: wheel zooms', 'wheel', 'accept', { target: { noPan: true } }],
  ['nopan: wheel zooms with panOnScroll and the zoom key', 'wheel', 'accept', { target: { noPan: true }, options: { panOnScroll: true, zoomActivationKeyPressed: true } }],
  ['pinch off: wheel with control', 'wheel', 'prevent', { sample: { ctrlKey: true }, options: { zoomOnPinch: false } }],
  ['pinch off: two fingers at once', 'touchstart', 'prevent', { sample: { touches: 2 }, options: { zoomOnPinch: false } }],
  ['pinch off: one finger', 'touchstart', 'accept', { options: { zoomOnPinch: false } }],
  ['no scroll handling: wheel', 'wheel', 'prevent', { options: { zoomOnScroll: false } }],
  ['no scroll handling: pinch still zooms', 'wheel', 'accept', { sample: { ctrlKey: true }, options: { zoomOnScroll: false } }],
  ['zoom key replaces zoomOnScroll', 'wheel', 'accept', { options: { zoomOnScroll: false, zoomActivationKeyPressed: true } }],
  ['not movable: mouse', 'mousedown', 'ignore', { options: { panOnDrag: false } }],
  ['not movable: touch', 'touchstart', 'ignore', { options: { panOnDrag: false } }],
  ['not movable: wheel zooms', 'wheel', 'accept', { options: { panOnDrag: false } }],
  ['button not listed', 'mousedown', 'ignore', { options: { panOnDrag: [1, 2] } }],
  ['button list does not reject the wheel', 'wheel', 'accept', { options: { panOnDrag: [1, 2] } }],
  ['button list does not reject touch', 'touchstart', 'accept', { options: { panOnDrag: [1, 2] } }],
  ['right button listed', 'mousedown', 'accept', { sample: { button: 2 }, options: { panOnDrag: [2] } }],
  ['right button, panOnDrag true', 'mousedown', 'ignore', { sample: { button: 2 } }],
  ['fourth button', 'mousedown', 'ignore', { sample: { button: 3 } }],
  ['control and drag', 'mousedown', 'ignore', { sample: { ctrlKey: true } }],
  ['control and drag, control is the pan key', 'mousedown', 'accept', { sample: { ctrlKey: true }, options: { panActivationKeyPressed: true } }],
  ['preventScrolling off: wheel scrolls the page', 'wheel', 'ignore', { options: { preventScrolling: false } }],
  ['preventScrolling off: pinch zooms', 'wheel', 'accept', { sample: { ctrlKey: true }, options: { preventScrolling: false } }],
  ['double click off', 'dblclick', 'ignore', { options: { zoomOnDoubleClick: false } }],
  ['pan on scroll ignores nopan', 'wheel', 'accept', { target: { noPan: true }, options: { panOnScroll: true } }],
  ['pan on scroll ignores the other switches', 'wheel', 'accept', { options: { ...off, panOnScroll: true } }],
  ['pan on scroll honours nowheel', 'wheel', 'ignore', { target: { noWheel: true }, options: { panOnScroll: true } }],
  ['pan on scroll: pinch over nowheel', 'wheel', 'prevent', { sample: { ctrlKey: true }, target: { noWheel: true }, options: { panOnScroll: true } }],
  ['pan on scroll yields to a selection', 'wheel', 'prevent', { options: { panOnScroll: true }, state: { userSelectionActive: true } }],
];

describe('gate', () => {
  it.each(rows)('%s', (_name, type, expected, { sample, target, options, state }) => {
    const verdict = gate(
      { ...samples[type], ...sample },
      { noPan: false, noWheel: false, nodeLike: false, ...target },
      { ...defaultOptions, ...options },
      { userSelectionActive: false, connectionInProgress: false, ...state },
    );
    expect(verdict).toBe(expected);
  });
});
