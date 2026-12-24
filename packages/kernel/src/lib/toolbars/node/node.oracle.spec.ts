import { arbitraries, differential, viewport as upstream } from '@wireloom/oracle';
import * as fc from 'fast-check';
import { describe } from 'vitest';

import { Position } from '../../model/index.js';
import type { Align } from '../../model/index.js';
import { getNodeToolbarTransform } from './index.js';

const input = fc.record({
  rect: arbitraries.rect(),
  viewport: arbitraries.viewport(),
  position: fc.constantFrom(Position.Top, Position.Right, Position.Bottom, Position.Left),
  offset: fc.double({ min: -500, max: 500, noNaN: true }),
  align: fc.constantFrom<Align[]>('start', 'center', 'end'),
});

describe('against upstream', () => {
  differential(
    'toolbars.getNodeToolbarTransform',
    input,
    ({ rect, viewport, position, offset, align }) => getNodeToolbarTransform(rect, viewport, position, offset, align),
    ({ rect, viewport, position, offset, align }) =>
      // The enum of upstream has the same values.
      upstream.getNodeToolbarTransform(rect, viewport, position as never, offset, align),
    { runs: 1000 },
  );
});
