/*
 * Property tests for the kernel: arbitraries for the model and one way to run a property, with a
 * fixed seed so a failure repeats. Not part of the package.
 */
import * as fc from 'fast-check';

import type { Dimensions, Node, Rect, Viewport, XYPosition } from '../model/index.js';

const coordinate = fc.double({ min: -1e6, max: 1e6, noNaN: true });
const size = fc.double({ min: 0, max: 1e4, noNaN: true });

export const arbitraries = {
  position: fc.record<XYPosition>({ x: coordinate, y: coordinate }),
  dimensions: fc.record<Dimensions>({ width: size, height: size }),
  rect: fc.record<Rect>({ x: coordinate, y: coordinate, width: size, height: size }),
  viewport: fc.record<Viewport>({
    x: coordinate,
    y: coordinate,
    zoom: fc.double({ min: 0.01, max: 100, noNaN: true }),
  }),
  /** A list of unparented nodes with unique ids. */
  nodes: fc.uniqueArray(
    fc.record<Node>({
      id: fc.string({ minLength: 1 }),
      position: fc.record({ x: coordinate, y: coordinate }),
      data: fc.constant({}),
    }),
    { selector: (node) => node.id },
  ),
};

/** `fc.assert` with the seed of this repository. Await it. */
export function checkProperty<Ts>(
  property: Parameters<typeof fc.assert<Ts>>[0],
  parameters: fc.Parameters<Ts> = {},
): Promise<void> {
  return fc.assert(property, { seed: 0x1f10, ...parameters });
}
