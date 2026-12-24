import { gesturePriorities } from './gestures';

it('gives a press to the most specific gesture', () => {
  const byPriority = Object.entries(gesturePriorities)
    .sort(([, a], [, b]) => b - a)
    .map(([name]) => name);
  expect(byPriority).toMatchInlineSnapshot(`
    [
      "pinch",
      "reconnect",
      "resize",
      "connect",
      "marquee",
      "click-connect",
      "selection-drag",
      "node-drag",
      "minimap-pan",
      "pane-pan",
      "minimap-zoom",
      "wheel-pan",
      "wheel-zoom",
      "double-click-zoom",
    ]
  `);
});
