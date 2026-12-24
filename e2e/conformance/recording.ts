import { pages, type PageEdge, type PageNode } from '../../apps/reference/src/shared/pages';
import type { Frame, HandleState } from '../../apps/reference/src/shared/probe';
import type { Settings } from '../../apps/reference/src/shared/settings';
import { WINDOW } from './flow-page';
import { settingsOf, type Trace } from './replay';
import type { Input, Scenario } from './scenario';

/**
 * What the React Flow page did with a scenario, as plain data: enough for a test that has neither the pages nor a
 * browser, and the reference when the page itself does not run.
 */
export interface Recording {
  readonly scenario: Scenario;
  /** The versions of the packages the page was built with. */
  readonly recordedWith: string;
  /** The graph and the options the page began with. */
  readonly graph: { readonly nodes: readonly PageNode[]; readonly edges: readonly PageEdge[] };
  readonly settings: Settings;
  readonly window: { readonly width: number; readonly height: number };
  /** Where the handles are, in flow coordinates relative to their nodes. */
  readonly handles: readonly HandleState[];
  readonly inputs: readonly Input[];
  /** `frames[n + 1]` follows `inputs[n]`. A part that is missing is the same as in the frame before. */
  readonly frames: readonly RecordedFrame[];
}

export type RecordedFrame = Partial<Omit<Frame, 'drawn'>> & { readonly drawn?: Partial<Frame['drawn']> };

export const toRecording = (trace: Trace, recordedWith: string): Recording => {
  const { nodes, edges } = pages[trace.scenario.page];
  return {
    scenario: trace.scenario,
    recordedWith,
    graph: { nodes, edges },
    settings: settingsOf(trace.scenario),
    window: WINDOW,
    handles: trace.handles,
    inputs: trace.inputs,
    frames: trace.frames.map((frame, index) => shorten(frame, trace.frames[index - 1])),
  };
};

export function toTrace({ scenario, inputs, handles, frames }: Recording): Trace {
  const whole: Frame[] = [];
  for (const { drawn, ...frame } of frames) {
    const before = whole.at(-1) ?? NOTHING;
    whole.push({ ...before, events: [], changes: [], ...frame, drawn: { ...before.drawn, ...drawn } });
  }
  return { scenario, inputs, handles, frames: whole };
}

const NOTHING: Frame = {
  nodes: [],
  edges: [],
  drawn: {
    nodes: {},
    edges: {},
    viewport: { x: 0, y: 0, zoom: 1 },
    marquee: null,
    selectionBox: null,
    connectionLine: null,
    focus: null,
  },
  events: [],
  changes: [],
};

function shorten({ drawn, events, changes, ...lists }: Frame, before: Frame | undefined): RecordedFrame {
  const drawnElsewhere = changed(drawn, before?.drawn);
  return {
    ...changed(lists, before),
    ...(Object.keys(drawnElsewhere).length > 0 ? { drawn: drawnElsewhere } : {}),
    ...(events.length > 0 ? { events } : {}),
    ...(changes.length > 0 ? { changes } : {}),
  };
}

function changed<Value extends object>(now: Value, before: Partial<Value> | undefined): Partial<Value> {
  const keys = (Object.keys(now) as (keyof Value)[]).filter(
    (key) => !before || JSON.stringify(now[key]) !== JSON.stringify(before[key]),
  );
  return Object.fromEntries(keys.map((key) => [key, now[key]])) as Partial<Value>;
}
