import { rendererPointToPoint, type XYPosition } from '@wireloom/kernel';
import type { ElementIds } from '@wireloom/primitives';
import type { FlowHarness } from './flow-harness';
import type { SampleDriver } from './sample-driver';

/** Does something with the driver and waits until the page shows it. */
export async function act(flow: FlowHarness, action: (driver: SampleDriver) => void): Promise<void> {
  action(flow.driver);
  await flow.settle();
}

/** A point of the flow in pixels of the container. */
export function toContainer(flow: FlowHarness, point: XYPosition): XYPosition {
  const { x, y, zoom } = flow.viewport();
  return rendererPointToPoint(point, [x, y, zoom]);
}

const deletion = 'selection.delete';

/** What the delete key does with exactly these elements selected, with the answer awaited. */
export async function deleteElements(flow: FlowHarness, elements: ElementIds): Promise<void> {
  const { selection, commands } = flow.runtime;
  if (!commands.list().some(({ id }) => id === deletion)) throw new Error(`The flow has no command "${deletion}".`);
  selection.replace(elements);
  await flow.settle();
  await commands.execute(deletion);
  await flow.settle();
}

/** What was found, or an error that lists what there is. */
export function found<T>(value: T | null | undefined, what: string, known: readonly string[]): T {
  if (value !== null && value !== undefined) return value;
  throw new Error(`There is no ${what}. There is ${known.length > 0 ? known.join(', ') : 'none at all'}.`);
}

/** The element of a node or an edge, or an error when it is not rendered. */
export function rendered(flow: FlowHarness, kind: 'node' | 'edge', id: string): Element {
  const element = flow.runtime.elements.elementOf(kind, id);
  if (!element) throw new Error(`The ${kind} "${id}" is not rendered.`);
  return element;
}

/** An error about something without a layout, which is what a test sees first under jsdom. */
export const notMeasured = (what: string): Error =>
  new Error(`${what} has no place yet. Add provideWireloomTesting() to the providers of the test.`);
