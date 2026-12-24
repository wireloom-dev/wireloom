import { placeMenu } from './place';
import { formatShortcut } from './shortcut';

const bounds = { x: 100, y: 50, width: 400, height: 300 };
const size = { width: 120, height: 80 };

describe('placeMenu', () => {
  it('opens after the point, and before it when there is no room', () => {
    expect(placeMenu({ x: 200, y: 100 }, size, bounds, false)).toEqual({ x: 200, y: 100 });
    expect(placeMenu({ x: 490, y: 340 }, size, bounds, false)).toEqual({ x: 370, y: 260 });
  });

  it('opens to the left in a right-to-left page, and to the right when there is no room', () => {
    expect(placeMenu({ x: 300, y: 100 }, size, bounds, true)).toEqual({ x: 180, y: 100 });
    expect(placeMenu({ x: 110, y: 100 }, size, bounds, true)).toEqual({ x: 110, y: 100 });
  });

  it('stays inside for a point that is outside, and for a menu larger than the flow', () => {
    expect(placeMenu({ x: 0, y: 1000 }, size, bounds, false)).toEqual({ x: 100, y: 270 });
    expect(placeMenu({ x: 300, y: 200 }, { width: 500, height: 400 }, bounds, false)).toEqual({ x: 100, y: 50 });
  });

  it('is bounded by nothing while the flow has no size', () => {
    const unknown = { x: 0, y: 0, width: 0, height: 0 };
    expect(placeMenu({ x: 900, y: 900 }, size, unknown, false)).toEqual({ x: 900, y: 900 });
    expect(placeMenu({ x: 900, y: 900 }, size, unknown, true)).toEqual({ x: 780, y: 900 });
  });
});

describe('formatShortcut', () => {
  it.each([
    ['Mod+a', false, 'Ctrl+A', 'Control+A'],
    ['Mod+a', true, '⌘A', 'Meta+A'],
    ['Alt+Shift+Control+x', true, '⌥⇧⌃X', 'Alt+Shift+Control+X'],
    ['Delete', false, 'Delete', 'Delete'],
    [' ', false, 'Space', 'Space'],
    ['Mod++', false, 'Ctrl++', 'Control++'],
  ])('writes %s (mac: %s)', (chord, mac, label, aria) => {
    expect(formatShortcut(chord, mac)).toEqual({ label, aria });
  });
});
