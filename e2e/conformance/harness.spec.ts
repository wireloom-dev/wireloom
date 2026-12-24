import { expect, test } from '@playwright/test';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import type { Frame } from '../../apps/reference/src/shared/probe';
import { compare } from './compare';
import { generate } from './generate';
import { judge, type Verdict } from './judge';
import { known } from './known';
import { toRecording, toTrace } from './recording';
import { reduce, shorterOnes } from './reduce';
import { makeReport, toMarkdown } from './report';
import { record, replay } from './replay';
import type { Scenario } from './scenario';
import { families } from './scenarios';

const root = join(import.meta.dirname, '../..');
const idsOf = ({ entries }: Verdict): string[] => entries.map(({ id }) => id);
const still: Frame = {
  nodes: [
    { id: 'a', position: { x: 0, y: 0 }, width: 10, height: 10, selected: false, dragging: false },
    { id: 'b', position: { x: 50, y: 0 }, width: 10, height: 10, selected: false, dragging: false },
  ],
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
const pathsOf = (react: Frame, ours: Frame): string[] => compare([react], [ours]).map(({ path }) => path);

test.describe('the comparison', () => {
  test('finds nothing between equal frames, and ignores what nobody sees', () => {
    expect(pathsOf(still, structuredClone(still))).toEqual([]);
    const near = { ...still, drawn: { ...still.drawn, viewport: { x: 0.0004, y: 0, zoom: 1 } } };
    expect(pathsOf(still, near)).toEqual([]);
  });

  test('names the value that differs', () => {
    const [a, b] = still.nodes;
    if (!a || !b) throw new Error('There are two nodes.');
    expect(pathsOf(still, { ...still, nodes: [{ ...a, position: { x: 0, y: 3 } }, b] })).toEqual([
      'nodes.a.position.y',
    ]);
    expect(pathsOf(still, { ...still, nodes: [b, a] })).toEqual(['nodes.order']);
    expect(pathsOf(still, { ...still, drawn: { ...still.drawn, viewport: { x: 0, y: 0, zoom: 2 } } })).toEqual([
      'drawn.viewport.zoom',
    ]);
  });

  test('compares events by their number, their details and their order', () => {
    const [click, change] = [
      { name: 'nodeClick', detail: { id: 'a' } },
      { name: 'selectionChange', detail: { nodes: 'a', edges: '' } },
    ];
    const told = { ...still, events: [click, change] };
    expect(pathsOf(told, { ...still, events: [change, click] })).toEqual(['events.order']);
    expect(pathsOf(told, { ...still, events: [click] })).toEqual(['events.selectionChange']);
    expect(pathsOf(told, { ...still, events: [{ ...click, detail: { id: 'b' } }, change] })).toEqual([
      'events.nodeClick.id',
    ]);
  });

  test('reports a page that stops early', () => {
    expect(compare([still, still], [still])).not.toEqual([]);
  });
});

test.describe('the register', () => {
  test('names every entry once, and where it is recorded', () => {
    const ids = known.map(({ id }) => id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const { kind, source } of known) {
      expect(source).toMatch(kind === 'difference' ? /^plan\/icr\/[\w-]+\.md$/ : /^docs\//);
      // A decision gets a number when it is accepted, and moves.
      expect(existsSync(join(root, source.replace(/, .*/, ''))), source).toBe(true);
    }
  });

  test('calls what it does not know unclassified, and lists what nothing shows any more', () => {
    const scenario: Scenario = { name: 'made up', page: 'drag', steps: [] };
    const trace = { scenario, inputs: [{ type: 'rest', frames: 1 } as const], handles: [], frames: [still, still] };
    const moved = { ...still, drawn: { ...still.drawn, viewport: { x: 9, y: 0, zoom: 1 } } };
    const verdict = judge(trace, [still, moved], []);
    expect(verdict.entries).toMatchObject([
      { kind: 'unclassified', first: { frame: 1, path: 'drawn.viewport.x', react: 0, ours: 9 } },
    ]);
    const report = makeReport('React Flow', true, [verdict]);
    expect(report.stale).toEqual(known.map(({ id }) => id));
    expect(makeReport('React Flow', false, [verdict]).stale).toEqual([]);
    expect(toMarkdown(report)).toContain(
      '| 1 | {"type":"rest","frames":1} | drawn.viewport.x | 0 | 9 | unclassified |',
    );
  });
});

test.describe('the generator', () => {
  test('makes the same scenario of the same seed', () => {
    const seeds = Array.from({ length: 200 }, (_, seed) => seed);
    expect(seeds.map(generate)).toEqual(seeds.map(generate));
    expect(new Set(seeds.map((seed) => JSON.stringify(generate(seed).steps))).size).toBeGreaterThan(190);
  });

  test('gets the same result for the same seed', async ({ browser, baseURL }) => {
    const origin = baseURL ?? '';
    for (const seed of [3, 11]) {
      const [once, again] = [
        await record(browser, origin, generate(seed)),
        await record(browser, origin, generate(seed)),
      ];
      expect(again).toEqual(once);
      expect(await replay(browser, origin, once)).toEqual(await replay(browser, origin, once));
    }
  });
});

test.describe('the reducer', () => {
  const long: Scenario = {
    name: 'long',
    page: 'drag',
    settings: { flow: { snapToGrid: true, autoPanSpeed: 3 }, minimap: { pannable: true } },
    steps: [
      { kind: 'keys', press: ['Tab', 'Escape'] },
      { kind: 'wheel', at: { x: 5, y: 5 }, turns: [[0, 4]] },
      {
        kind: 'pointer',
        path: [{ node: 'a' }, { move: [1, 1] }, { move: [90, 0] }],
        moves: 5,
        rest: 5,
        holding: ['Shift'],
      },
      { kind: 'wheel', at: { x: 9, y: 9 }, turns: [[0, 7]] },
      { kind: 'keys', press: ['Enter'] },
    ],
  };

  test('leaves out everything that is not needed', async () => {
    const shows = ({ settings, steps }: Scenario): Promise<boolean> =>
      Promise.resolve(
        settings?.flow?.snapToGrid === true &&
          steps.some(({ kind }) => kind === 'keys') &&
          steps.some((step) => step.kind === 'pointer' && JSON.stringify(step.path).includes('90')),
      );
    const shortest = await reduce(long, shows);
    expect(shortest.settings).toEqual({ flow: { snapToGrid: true } });
    expect(shortest.steps).toEqual([
      { kind: 'pointer', path: [{ node: 'a' }, { move: [90, 0] }], moves: 1 },
      { kind: 'keys', press: ['Enter'] },
    ]);
    for (const shorter of shorterOnes(shortest)) expect(await shows(shorter)).toBe(false);
  });

  test('stops at its limit', async () => {
    let tried = 0;
    await reduce(long, () => Promise.resolve(++tried > 0), 4);
    expect(tried).toBe(4);
  });
});

test.describe('a fault in the library', () => {
  // Ours gets an option the React Flow page does not have, which is what a fault would look like.
  const faulty = async (browser: Parameters<typeof record>[0], origin: string, scenario: Scenario) => {
    const trace = await record(browser, origin, scenario);
    const flow = { ...scenario.settings?.flow, snapToGrid: true, snapGrid: [40, 40] as [number, number] };
    const broken = { ...scenario, settings: { ...scenario.settings, flow } };
    return judge(trace, await replay(browser, origin, { ...trace, scenario: broken }));
  };

  test('is found, and shrunk to the drag that shows it', async ({ browser, baseURL }) => {
    test.setTimeout(180_000);
    const scenario: Scenario = {
      name: 'a fault',
      page: 'drag',
      settings: { flow: { autoPanSpeed: 5 } },
      steps: [
        { kind: 'pointer', path: [{ node: 'c' }] },
        { kind: 'wheel', at: { x: 700, y: 500 }, turns: [[0, 30]] },
        { kind: 'pointer', path: [{ node: 'a' }, { move: [50, 20] }, { move: [40, 10] }], moves: 2 },
        { kind: 'keys', press: ['Escape'] },
      ],
    };
    const unclassified = 'unclassified nodes.a.position.x';
    const shows = async (shorter: Scenario): Promise<boolean> =>
      (await faulty(browser, baseURL ?? '', shorter)).entries.some(
        ({ kind, first }) => `${kind} ${first.path}` === unclassified,
      );
    expect(await shows(scenario)).toBe(true);
    const shortest = await reduce(scenario, shows);
    expect(shortest.settings).toEqual({});
    expect(shortest.steps).toMatchObject([{ kind: 'pointer', path: [{ node: 'a' }, { move: [50, 20] }] }]);
  });
});

test('a recording holds everything of a trace', async ({ browser, baseURL }) => {
  const [scenario] = families.drag;
  if (!scenario) throw new Error('There are drags.');
  const trace = await record(browser, baseURL ?? '', scenario);
  const recording = toRecording(trace, 'React Flow');
  expect(toTrace(JSON.parse(JSON.stringify(recording)) as typeof recording)).toEqual(
    JSON.parse(JSON.stringify(trace)) as typeof trace,
  );
  expect(idsOf(judge(toTrace(recording), trace.frames))).toEqual([]);
});
