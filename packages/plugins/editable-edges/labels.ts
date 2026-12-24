import type { Edge, XYPosition } from '@wireloom/kernel';

/** The texts of the controls, for assistive technology. */
export interface EdgePointLabels {
  /** The name of the group of controls of an edge. */
  readonly group: (edge: Edge) => string;
  /** The name of a control point, by its number from 1. */
  readonly point: (number: number, count: number) => string;
  /** The name of a button that adds a control point, by the number the new one gets. */
  readonly add: (number: number) => string;
  /** What the keys do at a control point. */
  readonly help: string;
  /** Said after a key has moved a control point. */
  readonly moved: (number: number, position: Readonly<XYPosition>) => string;
}

/** The English texts. */
export const englishLabels: EdgePointLabels = {
  group: ({ ariaLabel, source, target }) => `Control points: ${ariaLabel ?? `Edge from ${source} to ${target}`}`,
  point: (number, count) => `Control point ${String(number)} of ${String(count)}`,
  add: (number) => `Add control point ${String(number)}`,
  help: 'Move the control point with the arrow keys and remove it with Delete. Escape goes back to the edge.',
  moved: (number, { x, y }) => `Moved control point ${String(number)} to x: ${String(x)}, y: ${String(y)}`,
};
