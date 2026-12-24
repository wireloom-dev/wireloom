import { arbitraries, differential, edges as upstream } from '@wireloom/oracle';
import * as fc from 'fast-check';
import { describe } from 'vitest';

import { getEdgeToolbarTransform } from './index.js';

const coordinate = fc.double({ min: -1e6, max: 1e6, noNaN: true });
const input = fc.record({
  x: coordinate,
  y: coordinate,
  viewport: arbitraries.viewport(),
  alignX: fc.constantFrom('left' as const, 'center' as const, 'right' as const, undefined),
  alignY: fc.constantFrom('top' as const, 'center' as const, 'bottom' as const, undefined),
});

describe('against upstream', () => {
  differential(
    'toolbars.getEdgeToolbarTransform',
    input,
    ({ x, y, viewport, alignX, alignY }) => getEdgeToolbarTransform(x, y, viewport.zoom, alignX, alignY),
    ({ x, y, viewport, alignX, alignY }) => upstream.getEdgeToolbarTransform(x, y, viewport.zoom, alignX, alignY),
    { runs: 1000 },
  );
});
