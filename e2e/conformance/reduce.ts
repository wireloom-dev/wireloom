import type { Settings } from '../../apps/reference/src/shared/settings';
import type { Scenario, Step } from './scenario';

/** Whether a scenario still shows what the longer one did. */
export type Shows = (scenario: Scenario) => Promise<boolean>;

/**
 * Shrinks a scenario for as long as it still shows the same. The result is as short as it gets by leaving things out:
 * without any one of its steps, places, keys or options it shows something else.
 *
 * @param limit - how many scenarios are tried at most
 */
export async function reduce(scenario: Scenario, shows: Shows, limit = 200): Promise<Scenario> {
  let shortest = scenario;
  let tried = 0;
  for (;;) {
    let shorter: Scenario | undefined;
    for (const candidate of shorterOnes(shortest)) {
      if (tried++ >= limit) return shortest;
      if (await shows(candidate)) {
        shorter = candidate;
        break;
      }
    }
    if (!shorter) return shortest;
    shortest = shorter;
  }
}

/** Every scenario with one thing less, the largest things first. */
export function* shorterOnes(scenario: Scenario): Generator<Scenario> {
  const { steps } = scenario;
  // Halves first, which saves most of the tries for a long scenario.
  if (steps.length > 3) {
    const middle = Math.floor(steps.length / 2);
    yield { ...scenario, steps: steps.slice(middle) };
    yield { ...scenario, steps: steps.slice(0, middle) };
  }
  if (steps.length > 1) for (const list of withoutOne(steps)) yield { ...scenario, steps: list };
  for (const settings of shorterSettings(scenario.settings)) yield { ...scenario, settings };
  for (const [index, step] of steps.entries()) {
    for (const shorter of shorterSteps(step)) yield { ...scenario, steps: replaced(steps, index, [shorter]) };
  }
}

function* shorterSettings(settings: Settings = {}): Generator<Settings> {
  for (const [group, value] of Object.entries(settings) as [keyof Settings, unknown][]) {
    const others = Object.fromEntries(Object.entries(settings).filter(([other]) => other !== group)) as Settings;
    if (typeof value !== 'object' || value === null || Object.keys(value).length === 0) {
      yield others;
      continue;
    }
    for (const name of Object.keys(value)) {
      const rest = Object.fromEntries(Object.entries(value).filter(([other]) => other !== name));
      yield Object.keys(rest).length > 0 ? { ...others, [group]: rest } : others;
    }
  }
}

function* shorterSteps(step: Step): Generator<Step> {
  if (step.kind === 'pointer') {
    const { rest, holding, moves, ...others } = step;
    const pace = moves === undefined ? {} : { moves };
    const keys = holding === undefined ? {} : { holding };
    if (rest) yield { ...others, ...pace, ...keys };
    if (holding) yield { ...others, ...pace, ...(rest ? { rest } : {}) };
    if (moves !== undefined && moves > 1) yield { ...step, moves: 1 };
    if (step.path.length > 1) {
      // The first place stays: a movement needs something to begin at.
      for (const path of withoutOne(step.path.slice(1))) yield { ...step, path: [...step.path.slice(0, 1), ...path] };
    }
  } else if (step.kind === 'wheel') {
    const { holding, ...others } = step;
    if (holding) yield others;
    if (step.turns.length > 1) for (const turns of withoutOne(step.turns)) yield { ...step, turns };
  } else if (step.kind === 'keys' && step.press.length > 1) {
    for (const press of withoutOne(step.press)) yield { ...step, press };
  }
}

function* withoutOne<Item>(items: readonly Item[]): Generator<Item[]> {
  for (let index = items.length - 1; index >= 0; index--) yield replaced(items, index, []);
}

const replaced = <Item>(items: readonly Item[], index: number, by: readonly Item[]): Item[] => [
  ...items.slice(0, index),
  ...by,
  ...items.slice(index + 1),
];
