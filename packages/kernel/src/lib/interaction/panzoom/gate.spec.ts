import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import { checkProperty } from '../../testing/property.js';
import {
  canPanZoom,
  type PanZoomGateOptions,
  type PanZoomGateState,
  type PanZoomSample,
  type PanZoomTarget,
  type PanZoomVerdict,
} from './index.js';

const options: PanZoomGateOptions = {
  panOnDrag: true,
  panOnScroll: false,
  zoomOnScroll: true,
  zoomOnPinch: true,
  zoomOnDoubleClick: true,
  preventScrolling: true,
  selectionKeyPressed: false,
  panActivationKeyPressed: false,
  zoomActivationKeyPressed: false,
};
const target: PanZoomTarget = { noPan: false, noWheel: false, nodeLike: false };
const state: PanZoomGateState = { userSelectionActive: false, connectionInProgress: false };

type Given = Partial<Omit<PanZoomSample, 'type'> & PanZoomTarget & PanZoomGateOptions & PanZoomGateState>;
type Row = [name: string, type: PanZoomSample['type'], expected: PanZoomVerdict, given: Given];

const off = { panOnDrag: false, zoomOnScroll: false, panOnScroll: false, zoomOnDoubleClick: false, zoomOnPinch: false };
const node = { nodeLike: true, noPan: true };

// The rows of the WP-015 spike, then the pressed keys.
const rows: Row[] = [
  ['defaults: wheel', 'wheel', 'accept', {}],
  ['defaults: mouse', 'mouse', 'accept', {}],
  ['defaults: touch', 'touch', 'accept', {}],
  ['defaults: double click', 'doubleClick', 'accept', {}],
  ['middle button on a node pans when panOnDrag is true', 'mouse', 'accept', { button: 1, ...node }],
  ['middle button on a node pans when panOnDrag lists 1', 'mouse', 'accept', { button: 1, ...node, panOnDrag: [1] }],
  [
    'middle button on a node does not when panOnDrag lacks 1',
    'mouse',
    'ignore',
    { button: 1, ...node, panOnDrag: [2] },
  ],
  [
    'middle button on a node pans even during a selection',
    'mouse',
    'accept',
    { button: 1, ...node, userSelectionActive: true },
  ],
  ['everything off: mouse', 'mouse', 'ignore', off],
  ['everything off: wheel is swallowed', 'wheel', 'prevent', off],
  ['everything off: a pinch is left to the browser', 'touch', 'ignore', { ...off, touches: 2 }],
  ['selection active: mouse', 'mouse', 'ignore', { userSelectionActive: true }],
  ['selection active: wheel is swallowed', 'wheel', 'prevent', { userSelectionActive: true }],
  ['connecting: no drag', 'mouse', 'ignore', { connectionInProgress: true }],
  ['connecting: no touch', 'touch', 'ignore', { connectionInProgress: true }],
  ['connecting: no pinch', 'touch', 'ignore', { touches: 2, connectionInProgress: true }],
  ['connecting: wheel works', 'wheel', 'accept', { connectionInProgress: true }],
  ['nowheel: wheel scrolls the page', 'wheel', 'ignore', { noWheel: true }],
  ['nowheel: pinch does not zoom the page', 'wheel', 'prevent', { control: true, noWheel: true }],
  ['nowheel: drag works', 'mouse', 'accept', { noWheel: true }],
  ['nopan: drag', 'mouse', 'ignore', { noPan: true }],
  ['nopan: touch', 'touch', 'ignore', { noPan: true }],
  ['nopan: double click', 'doubleClick', 'ignore', { noPan: true }],
  ['nopan: wheel zooms', 'wheel', 'accept', { noPan: true }],
  [
    'nopan: wheel zooms with panOnScroll and the zoom key',
    'wheel',
    'accept',
    { noPan: true, panOnScroll: true, zoomActivationKeyPressed: true },
  ],
  ['pinch off: wheel with control', 'wheel', 'prevent', { control: true, zoomOnPinch: false }],
  ['pinch off: two fingers', 'touch', 'prevent', { touches: 2, zoomOnPinch: false }],
  ['pinch off: one finger', 'touch', 'accept', { touches: 1, zoomOnPinch: false }],
  ['no scroll handling: wheel', 'wheel', 'prevent', { zoomOnScroll: false }],
  ['no scroll handling: pinch still zooms', 'wheel', 'accept', { control: true, zoomOnScroll: false }],
  ['zoom key replaces zoomOnScroll', 'wheel', 'accept', { zoomOnScroll: false, zoomActivationKeyPressed: true }],
  ['not movable: mouse', 'mouse', 'ignore', { panOnDrag: false }],
  ['not movable: touch', 'touch', 'ignore', { panOnDrag: false }],
  ['not movable: wheel zooms', 'wheel', 'accept', { panOnDrag: false }],
  ['button not listed', 'mouse', 'ignore', { panOnDrag: [1, 2] }],
  ['button list does not reject the wheel', 'wheel', 'accept', { panOnDrag: [1, 2] }],
  ['button list does not reject touch', 'touch', 'accept', { panOnDrag: [1, 2] }],
  ['left button listed', 'mouse', 'accept', { panOnDrag: [0] }],
  ['middle button, panOnDrag true', 'mouse', 'accept', { button: 1 }],
  ['right button listed', 'mouse', 'accept', { button: 2, panOnDrag: [2] }],
  ['right button, panOnDrag true', 'mouse', 'ignore', { button: 2 }],
  ['fourth button', 'mouse', 'ignore', { button: 3 }],
  ['control and drag', 'mouse', 'ignore', { control: true }],
  ['control and drag, control is the pan key', 'mouse', 'accept', { control: true, panActivationKeyPressed: true }],
  ['control and double click', 'doubleClick', 'ignore', { control: true }],
  ['preventScrolling off: wheel scrolls the page', 'wheel', 'ignore', { preventScrolling: false }],
  ['preventScrolling off: pinch zooms', 'wheel', 'accept', { control: true, preventScrolling: false }],
  ['double click off', 'doubleClick', 'ignore', { zoomOnDoubleClick: false }],
  ['pan on scroll ignores nopan', 'wheel', 'accept', { noPan: true, panOnScroll: true }],
  ['pan on scroll ignores the other switches', 'wheel', 'accept', { ...off, panOnScroll: true }],
  ['pan on scroll honours nowheel', 'wheel', 'ignore', { noWheel: true, panOnScroll: true }],
  ['pan on scroll: pinch over nowheel', 'wheel', 'prevent', { control: true, noWheel: true, panOnScroll: true }],
  ['pan on scroll yields to a selection', 'wheel', 'prevent', { panOnScroll: true, userSelectionActive: true }],
  ['selection key: no drag', 'mouse', 'ignore', { selectionKeyPressed: true }],
  ['selection key: no middle button on a node', 'mouse', 'ignore', { ...node, button: 1, selectionKeyPressed: true }],
  ['selection key: no touch', 'touch', 'ignore', { selectionKeyPressed: true }],
  [
    'selection key wins over the pan key',
    'mouse',
    'ignore',
    { selectionKeyPressed: true, panActivationKeyPressed: true },
  ],
  ['selection key: wheel zooms', 'wheel', 'accept', { selectionKeyPressed: true }],
  ['pan key: a drag pans without panOnDrag', 'mouse', 'accept', { panOnDrag: false, panActivationKeyPressed: true }],
  [
    'pan key: a drag pans with an unlisted button',
    'mouse',
    'accept',
    { panOnDrag: [2], panActivationKeyPressed: true },
  ],
  ['pan key: the wheel pans', 'wheel', 'accept', { ...off, panActivationKeyPressed: true }],
];

const verdict = (type: PanZoomSample['type'], given: Given): PanZoomVerdict => {
  const { button = 0, control = false, touches = type === 'touch' ? 1 : 0, ...rest } = given;
  const all = { ...target, ...options, ...state, ...rest };
  return canPanZoom({ type, button, control, touches }, all, all, all);
};

describe('canPanZoom', () => {
  it.each(rows)('%s', (_name, type, expected, given) => {
    expect(verdict(type, given)).toBe(expected);
  });

  // The filter needs an element and the class names, so the oracle cannot call it in Node. This is
  // filter.ts and the two wheel handlers written down as they are, against the table.
  it('answers as the filter and the wheel handlers of upstream for any combination', async () => {
    const upstream = (
      s: PanZoomSample,
      t: PanZoomTarget,
      o: PanZoomGateOptions,
      g: PanZoomGateState,
    ): PanZoomVerdict => {
      const panOnDrag = !o.selectionKeyPressed && (o.panActivationKeyPressed || o.panOnDrag);
      const panOnScroll = o.panActivationKeyPressed || o.panOnScroll;
      const list = typeof panOnDrag === 'boolean' ? null : panOnDrag;
      const wheel = s.type === 'wheel';
      const mouse = s.type === 'mouse';
      const zoomScroll = o.zoomActivationKeyPressed || o.zoomOnScroll;
      const pinchZoom = o.zoomOnPinch && s.control;
      const filter = (): boolean | 'prevent' => {
        if ((panOnDrag === true || list?.includes(1)) && s.button === 1 && mouse && t.nodeLike) return true;
        if (!panOnDrag && !zoomScroll && !panOnScroll && !o.zoomOnDoubleClick && !o.zoomOnPinch) return false;
        if (g.userSelectionActive) return false;
        if (g.connectionInProgress && !wheel) return false;
        if (t.noWheel && wheel) return false;
        if (t.noPan && (!wheel || (panOnScroll && !o.zoomActivationKeyPressed))) return false;
        if (!o.zoomOnPinch && s.control && wheel) return false;
        if (!o.zoomOnPinch && s.type === 'touch' && s.touches > 1) return 'prevent';
        if (!zoomScroll && !panOnScroll && !pinchZoom && wheel) return false;
        if (!panOnDrag && (mouse || s.type === 'touch')) return false;
        if (list && mouse && !list.includes(s.button)) return false;
        return (!s.control || wheel || o.panActivationKeyPressed) && (!!list?.includes(s.button) || s.button <= 1);
      };
      if (wheel) {
        if (t.noWheel) return s.control ? 'prevent' : 'ignore';
        if (panOnScroll && !o.zoomActivationKeyPressed && !g.userSelectionActive) return 'accept';
        if (!o.preventScrolling && !s.control) return 'ignore';
        return filter() ? 'accept' : 'prevent';
      }
      if (s.type === 'doubleClick' && !o.zoomOnDoubleClick) return 'ignore';
      const allowed = filter();
      return allowed === true ? 'accept' : allowed || 'ignore';
    };

    const flag = fc.boolean();
    const samples = fc.oneof(
      fc.record({
        type: fc.constantFrom('wheel', 'doubleClick'),
        button: fc.constant(0),
        control: flag,
        touches: fc.constant(0),
      }),
      fc.record({
        type: fc.constant('mouse'),
        button: fc.integer({ min: 0, max: 3 }),
        control: flag,
        touches: fc.constant(0),
      }),
      fc.record({
        type: fc.constant('touch'),
        button: fc.constant(0),
        control: flag,
        touches: fc.integer({ min: 1, max: 2 }),
      }),
    ) as fc.Arbitrary<PanZoomSample>;
    await checkProperty(
      fc.property(
        samples,
        fc.record({ noPan: flag, noWheel: flag, nodeLike: flag }),
        fc.record({
          panOnDrag: fc.oneof(flag, fc.subarray([0, 1, 2])),
          panOnScroll: flag,
          zoomOnScroll: flag,
          zoomOnPinch: flag,
          zoomOnDoubleClick: flag,
          preventScrolling: flag,
          selectionKeyPressed: flag,
          panActivationKeyPressed: flag,
          zoomActivationKeyPressed: flag,
        }),
        fc.record({ userSelectionActive: flag, connectionInProgress: flag }),
        (s, t, o, g) => {
          expect(canPanZoom(s, t, o, g)).toBe(upstream(s, t, o, g));
        },
      ),
      { numRuns: 20_000 },
    );
  });
});
