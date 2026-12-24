import { pages } from '../../apps/reference/src/shared/pages';
import type { Frame } from '../../apps/reference/src/shared/probe';
import { compare, type Difference } from './compare';
import { known, type Known, type Moment } from './known';
import { settingsOf, type Trace } from './replay';
import type { Input } from './scenario';

/** One reason why the pages differ in a scenario. */
export interface Entry {
  readonly id: string;
  readonly kind: Known['kind'] | 'unclassified';
  readonly source: string;
  readonly what: string;
  /** The first value that differs for this reason, and what led to it. */
  readonly first: Difference & { readonly input: Input | null };
  /** How many values do. */
  readonly count: number;
}

/** What came out of one scenario. */
export interface Verdict {
  readonly scenario: string;
  readonly frames: number;
  /** How many of them were compared: after an entry that `diverges` the flows are not in the same state any more. */
  readonly compared: number;
  /** The reasons in the order they show up: the first one has the first frame where the pages differ. */
  readonly entries: readonly Entry[];
}

/** Compares both sides of a scenario and says for every difference why it is there. */
export function judge(trace: Trace, ours: readonly Frame[], register: readonly Known[] = known): Verdict {
  const differences = compare(trace.frames, ours);
  const moments = momentsOf(trace, ours);
  const entries = new Map<string, Entry>();
  let last = trace.frames.length - 1;
  for (const difference of differences) {
    const { frame } = difference;
    if (frame > last) break;
    const moment = moments[frame];
    const reason = moment && register.find((entry) => entry.explains(difference, moment));
    const { id, kind, source, what } = reason ?? unclassified(difference);
    const entry = entries.get(id);
    entries.set(id, {
      ...{ id, kind, source, what },
      first: entry?.first ?? { ...difference, input: moment?.input ?? null },
      count: (entry?.count ?? 0) + 1,
    });
    if (reason?.diverges) last = frame;
  }
  return {
    scenario: trace.scenario.name,
    frames: trace.frames.length,
    compared: last + 1,
    entries: [...entries.values()],
  };
}

const unclassified = ({ path }: Difference) => ({
  id: `unclassified ${path}`,
  kind: 'unclassified' as const,
  source: '',
  what: 'Nobody has looked at this yet.',
});

/** What was going on in every frame. */
function momentsOf({ scenario, inputs, frames }: Trace, ours: readonly Frame[]): Moment[] {
  let options = settingsOf(scenario).flow ?? {};
  let isDown = false;
  let hasShifted = false;
  let held: ReadonlySet<string> = new Set();
  let pressedWith = held;
  return frames.flatMap((react, index) => {
    const input = inputs[index - 1];
    const other = ours[index];
    if (!other) return [];
    const wasDown = isDown;
    if (input?.type === 'options') options = { ...options, ...input.settings.flow };
    if (input?.type === 'down') {
      isDown = true;
      pressedWith = held;
    }
    if (input?.type === 'up') isDown = false;
    if (input?.type === 'touch') isDown = input.points.length > 0;
    if (input?.type === 'keydown') held = new Set([...held, input.key]);
    if (input?.type === 'keyup') held = new Set([...held].filter((key) => key !== input.key));
    const before = frames[index - 1];
    const shifts = before !== undefined && scene(before) !== scene(react);
    const pressed = wasDown || isDown;
    const shifted = hasShifted || shifts;
    hasShifted = shifts || pressed || (hasShifted && input?.type !== 'move');
    return {
      options,
      nodes: pages[scenario.page].nodes,
      page: scenario.page,
      input,
      earlier: inputs.slice(0, Math.max(index - 1, 0)),
      pressed,
      held,
      pressedWith,
      shifted,
      react,
      ours: other,
      before,
    };
  });
}

/** Where everything is that a pointer can be over. */
const scene = ({ drawn: { nodes, edges, viewport, selectionBox } }: Frame): string =>
  JSON.stringify([nodes, edges, viewport, selectionBox]);
