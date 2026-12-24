import type { FlowEvent, Frame } from '../../apps/reference/src/shared/probe';

/** One value that is not the same on both pages. */
export interface Difference {
  /** Which frame: 0 is the start, n the one after input n. */
  readonly frame: number;
  /**
   * Which value, as a path: `nodes.a.position.x`, `drawn.viewport.zoom`, `events.nodeDrag` or `events.order`. Nodes
   * and edges are found by id.
   */
  readonly path: string;
  /** `undefined` for something only one side has. */
  readonly react: unknown;
  readonly ours: unknown;
}

/**
 * How far two numbers may be apart, in pixels, flow units or as a zoom: both sides round to 1e-6 when they read the
 * page, and d3 multiplies its transforms in another order than the kernel does. Nobody sees a hundredth of this.
 */
export const TOLERANCE = 1e-3;

/** Every difference between two pages that got the same input, in the order of the frames. */
export function compare(react: readonly Frame[], ours: readonly Frame[]): Difference[] {
  const count = Math.max(react.length, ours.length);
  return Array.from({ length: count }, (_, frame) => compareFrames(frame, react[frame], ours[frame])).flat();
}

function compareFrames(frame: number, react: Frame | undefined, ours: Frame | undefined): Difference[] {
  if (!react || !ours) return [{ frame, path: 'frame', react: Boolean(react), ours: Boolean(ours) }];
  const { events: reactEvents, changes: reactChanges, ...reactState } = react;
  const { events: ourEvents, changes: ourChanges, ...ourState } = ours;
  const at = (difference: Omit<Difference, 'frame'>): Difference => ({ frame, ...difference });
  return [
    ...compareValues('', reactState, ourState).map(at),
    ...compareEvents(reactEvents, ourEvents).map(at),
    ...compareChanges(reactChanges, ourChanges).map(at),
  ];
}

type Found = Omit<Difference, 'frame'>;

function compareValues(path: string, react: unknown, ours: unknown): Found[] {
  if (Object.is(react, ours) || close(react, ours)) return [];
  if (typeof react === 'string' && typeof ours === 'string')
    return sameText(react, ours) ? [] : [{ path, react, ours }];
  if (!isObject(react) || !isObject(ours)) return [{ path, react, ours }];
  const [left, right] = [entries(react), entries(ours)];
  const found = [...new Set([...left.keys(), ...right.keys()])].flatMap((key) =>
    compareValues(path ? `${path}.${key}` : key, left.get(key), right.get(key)),
  );
  // The order of the elements decides about who lies above whom.
  const order = [...left.keys()].filter((key) => right.has(key));
  const ourOrder = [...right.keys()].filter((key) => left.has(key));
  if (Array.isArray(react) && order.join() !== ourOrder.join()) {
    found.push({ path: `${path}.order`, react: order.join(' '), ours: ourOrder.join(' ') });
  }
  return found;
}

/** The same events, as often, with the same details and in the same order. */
function compareEvents(react: readonly FlowEvent[], ours: readonly FlowEvent[]): Found[] {
  const found: Found[] = [];
  const paired = new Set<string>();
  for (const name of new Set([...react, ...ours].map((event) => event.name))) {
    const left = detailsOf(name, react);
    const right = detailsOf(name, ours);
    if (left.length === right.length) {
      paired.add(name);
      found.push(...left.flatMap((detail, index) => compareValues(`events.${name}`, detail, right[index])));
    } else found.push({ path: `events.${name}`, react: left, ours: right });
  }
  // What one side tells more often is reported above, and must not hide the order of the others.
  const [left, right] = [react, ours].map((events) =>
    events.flatMap(({ name }) => (paired.has(name) ? [name] : [])).join(' '),
  );
  if (left !== right) found.push({ path: 'events.order', react: left, ours: right });
  return found;
}

const detailsOf = (name: string, events: readonly FlowEvent[]) =>
  events.flatMap((event) => (event.name === name ? [event.detail] : []));

/** Changes are a set: which ones come together in one changeset is up to the library (ADR-0015). */
function compareChanges(react: readonly string[], ours: readonly string[]): Found[] {
  const missing = [...new Set(react)].filter((change) => !ours.some((other) => sameText(change, other)));
  const extra = [...new Set(ours)].filter((change) => !react.some((other) => sameText(change, other)));
  return [
    ...missing.map((change) => ({ path: `changes.${kindOf(change)}`, react: change, ours: undefined })),
    ...extra.map((change) => ({ path: `changes.${kindOf(change)}`, react: undefined, ours: change })),
  ];
}

/** `node a position 1,2 dragging` is a `node.position`. */
function kindOf(change: string): string {
  const [entity = '', , type = ''] = change.split(' ');
  return `${entity}.${type}`;
}

const NUMBER = /-?\d+(?:\.\d+)?/g;

/** Texts such as the path of an edge are the same when their words are and their numbers are close. */
function sameText(react: string, ours: string): boolean {
  if (react === ours) return true;
  if (react.replaceAll(NUMBER, '#') !== ours.replaceAll(NUMBER, '#')) return false;
  const numbers = ours.match(NUMBER) ?? [];
  return (react.match(NUMBER) ?? []).every((number, index) => close(Number(number), Number(numbers[index])));
}

const close = (react: unknown, ours: unknown): boolean =>
  typeof react === 'number' && typeof ours === 'number' && Math.abs(react - ours) <= TOLERANCE;

const isObject = (value: unknown): value is object => typeof value === 'object' && value !== null;

/** Elements of a list are found by id, so one that is missing does not shift the others. */
function entries(value: object): Map<string, unknown> {
  if (!Array.isArray(value)) return new Map(Object.entries(value));
  return new Map(
    value.map((item: unknown, index) => [isObject(item) && 'id' in item ? String(item.id) : String(index), item]),
  );
}
