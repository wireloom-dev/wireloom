// What each opt-in feature costs, against the same flow without it, in the same run. The guide for performance has
// the table. `node e2e/bench/run.mjs --features` starts it; the normal run and its scenarios know nothing of it.
import { expect, type Browser } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { Feature } from '../../apps/bench/src/features/names';
import { PANE, middleOf, type GraphKind, type View } from '../../apps/bench/src/shared/graph';
import type { Until } from '../../apps/bench/src/shared/recorder';
import { FlowPage, type Sample } from './flow-page';
import { quantile } from './report';

/** What is measured in a page of its own. */
interface Setting {
  readonly feature: Feature;
  readonly graph: GraphKind;
  readonly view: View;
  readonly culled?: boolean;
}

const plain: Setting = { feature: 'none', graph: 'grid', view: 'fit' };

export interface Row {
  readonly title: string;
  readonly with: Setting;
  readonly without: Setting;
  /** What an application imports for it, to weigh it. Without one it is in every application already. */
  readonly imports?: string;
  /** What cannot be measured here, or what nobody does with it. */
  readonly leaveOut?: readonly Metric[];
}

const METRICS = ['firstRender', 'drag', 'pan', 'atRest'] as const;
export type Metric = (typeof METRICS)[number];

const feature = (name: Feature, title: string, imports?: string, leaveOut?: readonly Metric[]): Row => ({
  title,
  with: { ...plain, feature: name },
  without: plain,
  ...(imports && { imports }),
  ...(leaveOut && { leaveOut }),
});

export const ROWS: readonly Row[] = [
  feature('background', '`<wl-background>`', "export { Background } from '@wireloom/core/background';"),
  feature('controls', '`<wl-controls>`', "export { Controls } from '@wireloom/core/controls';"),
  feature('minimap', '`<wl-minimap>`', "export { MiniMap } from '@wireloom/core/minimap';"),
  feature(
    'node-toolbar',
    'A `<wl-node-toolbar>` in every node, open in the selected one',
    "export { NodeToolbar } from '@wireloom/core/node-toolbar';",
  ),
  feature(
    'node-template',
    'Nodes from a template instead of a component',
    "export { WlNodeType } from '@wireloom/core';",
  ),
  {
    title: '`onlyRenderVisibleElements`, everything in view',
    with: { ...plain, culled: true },
    without: plain,
  },
  {
    title: '`onlyRenderVisibleElements`, close up',
    with: { ...plain, view: 'centre', culled: true },
    without: { ...plain, view: 'centre' },
  },
  feature('canvas-edges', 'Canvas edges', "export { provideCanvasEdgeLayer } from '@wireloom/renderers/canvas';"),
  feature('webgl-edges', 'WebGL edges', "export { provideWebglEdgeLayer } from '@wireloom/renderers/webgl';"),
  feature(
    'level-of-detail',
    'Canvas edges with `levelOfDetail`, nodes as pictures',
    "export { provideCanvasEdgeLayer } from '@wireloom/renderers/canvas';",
    // A picture cannot be dragged.
    ['drag'],
  ),
  feature(
    'spatial-index',
    '`withSpatialIndex(packedRTree)`',
    "export { packedRTree } from '@wireloom/plugins/spatial-index';",
  ),
  feature('history', '`wlHistory`', "export { WlHistory } from '@wireloom/plugins/history';"),
  feature('helper-lines', '`wlHelperLines`', "export { WlHelperLines } from '@wireloom/plugins/helper-lines';"),
  // A drag of the pane draws the lasso instead of a pan.
  feature('lasso', '`wlLasso`', "export { WlLasso } from '@wireloom/plugins/lasso';", ['pan']),
  {
    ...feature(
      'routing',
      'All edges routed at right angles',
      "export { orthogonalRouter, withEdgeRouting } from '@wireloom/routing';",
    ),
    with: { ...plain, feature: 'routing', graph: 'woven' },
    without: { ...plain, graph: 'woven' },
  },
  // It paints by itself all the time, so everything else would have some of these frames in it.
  feature('animated-edges', 'All edges `animated`', undefined, ['firstRender', 'drag', 'pan']),
];

type Numbers = Partial<Record<Metric, number>>;

const WARM_UP = 10;
/**
 * The pointer goes to and fro, never twice to the same place in a row. The steps are longer than the 10 pixels in
 * which helper lines hold a node, so each of them shows.
 */
const sway = (step: number): number => 11 * (10 - Math.abs(10 - (step % 20)));

/** Presses at a point and moves; every step ends when the element looks different. */
async function drag(flow: FlowPage, from: { x: number; y: number }, moves: string, steps: number): Promise<Sample> {
  const { mouse } = flow.page;
  const to = (step: number): Promise<void> => mouse.move(from.x + sway(step), from.y + sway(step));
  const until: Until = { changed: moves, attribute: 'style' };
  await mouse.move(from.x, from.y);
  await mouse.down();
  for (let step = 1; step <= WARM_UP; step++) await to(step);
  const sample = await flow.measure('pointermove', steps, until, (index) => to(WARM_UP + 1 + index));
  await mouse.up();
  return sample;
}

async function measurePage(
  { fast, paced }: { fast: Browser; paced: Browser },
  url: string,
  setting: Setting,
  { size, steps }: { size: number; steps: number },
  leaveOut: readonly Metric[],
): Promise<Numbers> {
  const { feature: name, graph, view, culled = false } = setting;
  const options = { library: 'wireloom', size, graph, view, culled, edges: 'svg', feature: name } as const;
  // Where the nodes are pictures there is a canvas and no node.
  const until = (flow: FlowPage): Until => (name === 'level-of-detail' ? { count: 1, of: 'canvas' } : flow.shown('a'));

  const flow = await FlowPage.open(fast, url, options);
  // Until the page is at rest: some features do their work after the frame that shows the nodes.
  const firstRender = await flow.busy(async () => {
    await flow.repeat('click', 1, until(flow), () => flow.press('mount'));
    await flow.page.waitForTimeout(500);
  });
  // Beside the nodes at every zoom: on the left in a gap between two rows.
  const pan = leaveOut.includes('pan')
    ? undefined
    : await drag(flow, flow.inPane({ x: 20, y: PANE.height / 2 + 50 }), flow.selector('viewport'), steps);
  let dragged: Sample | undefined;
  if (!leaveOut.includes('drag')) {
    const id = `a-${String(middleOf(size))}`;
    const before = await flow.box(flow.node(id));
    dragged = await drag(flow, await flow.centre(flow.node(id)), flow.nodeSelector(id), steps);
    expect((await flow.box(flow.node(id))).x).toBeGreaterThan(before.x);
  }
  await flow.close();

  // With the frame rate of a screen: what moves by itself does it once per frame.
  const still = await FlowPage.open(paced, url, options);
  await still.repeat('click', 1, until(still), () => still.press('mount'));
  await still.page.waitForTimeout(500);
  const atRest = await still.busy(() => still.page.waitForTimeout(1000));
  await still.close();
  return {
    atRest,
    ...(!leaveOut.includes('firstRender') && { firstRender }),
    ...(dragged && { drag: dragged.frame }),
    ...(pan && { pan: pan.frame }),
  };
}

/** How much more one page takes than the other one of its round: the median, and the quarter on each side of it. */
export interface Cost {
  readonly without: number;
  readonly more: number;
  readonly from: number;
  readonly to: number;
}

export interface FeatureResult {
  readonly title: string;
  readonly bytes?: number;
  readonly costs: Partial<Record<Metric, Cost>>;
}

/** The cost of one metric from the pairs of all rounds. */
export function costOf(pairs: readonly { with: number; without: number }[]): Cost {
  const more = pairs.map((pair) => pair.with - pair.without);
  return {
    without: quantile(
      pairs.map(({ without }) => without),
      0.5,
    ),
    more: quantile(more, 0.5),
    from: quantile(more, 0.25),
    to: quantile(more, 0.75),
  };
}

const HEAD: Record<Metric, string> = {
  firstRender: 'First render',
  drag: 'Drag step',
  pan: 'Pan step',
  atRest: 'At rest, per second',
};

/** `+1.2 (0.9 to 1.6) of 9.8`, or that nothing was found: half of the rounds are on both sides of no difference. */
export function toText({ without, more, from, to }: Cost): string {
  const digits = without > 100 ? 0 : 1;
  const signed = `${more > 0 ? '+' : ''}${more.toFixed(digits)}`;
  const range = `${from.toFixed(digits)} to ${to.toFixed(digits)}`;
  return `${from <= 0 && to >= 0 ? `none found (${range})` : `${signed} (${range})`} of ${without.toFixed(digits)}`;
}

export function toTable(results: readonly FeatureResult[]): string {
  const rows = results.map(({ title, bytes, costs }) => [
    title,
    bytes === undefined ? '0' : String(bytes),
    ...METRICS.map((metric) => {
      const cost = costs[metric];
      return cost ? toText(cost) : '';
    }),
  ]);
  const head = ['Feature', 'Bytes', ...METRICS.map((metric) => HEAD[metric])];
  return [head, head.map(() => '---'), ...rows].map((row) => `| ${row.join(' | ')} |`).join('\n');
}

export interface FeatureOptions {
  readonly size: number;
  readonly rounds: number;
  readonly steps: number;
  /** Parts of the titles, or nothing for all. */
  readonly only?: string;
  readonly directory: string;
}

/** What the imports of the rows add to an application, by title. The packages have to be built. */
function weigh(rows: readonly Row[]): Record<string, number> {
  const imports = Object.fromEntries(rows.flatMap((row) => (row.imports ? [[row.title, row.imports]] : [])));
  const script = join(import.meta.dirname, 'weigh.mjs');
  const text = execFileSync(process.execPath, [script, JSON.stringify(imports)], { encoding: 'utf8' });
  return JSON.parse(text) as Record<string, number>;
}

/** Measures every feature beside the flow without it, in turns, and writes the table and the numbers. */
export async function measureFeatures(
  browser: Browser,
  url: string,
  options: FeatureOptions,
  log: (line: string) => void,
): Promise<FeatureResult[]> {
  const rows = ROWS.filter(({ title }) => title.includes(options.only ?? ''));
  const weights = weigh(rows);
  const paced = await browser.browserType().launch({ args: [] });
  const pairs = new Map<string, { with: Numbers; without: Numbers }[]>(rows.map(({ title }) => [title, []]));
  for (let round = 0; round < options.rounds; round++) {
    for (const row of rows) {
      const pair: { with?: Numbers; without?: Numbers } = {};
      for (const side of round % 2 === 0 ? (['with', 'without'] as const) : (['without', 'with'] as const)) {
        pair[side] = await measurePage({ fast: browser, paced }, url, row[side], options, row.leaveOut ?? []);
      }
      pairs.get(row.title)?.push({ with: pair.with ?? {}, without: pair.without ?? {} });
    }
    log(`round ${String(round + 1)} of ${String(options.rounds)} is done`);
  }
  await paced.close();

  const results = rows.map(({ title }): FeatureResult => {
    const costs: Partial<Record<Metric, Cost>> = {};
    for (const metric of METRICS) {
      const both = (pairs.get(title) ?? []).flatMap((pair) => {
        const one = { with: pair.with[metric], without: pair.without[metric] };
        return one.with === undefined || one.without === undefined ? [] : [{ with: one.with, without: one.without }];
      });
      if (both.length > 0) costs[metric] = costOf(both);
    }
    const bytes = weights[title];
    return { title, costs, ...(bytes !== undefined && { bytes }) };
  });

  const directory = resolve(import.meta.dirname, '../..', options.directory);
  mkdirSync(directory, { recursive: true });
  const about = `Processor milliseconds of the main thread, ${String(options.size)} nodes, ${String(options.rounds)} rounds of ${String(options.steps)} steps: the median of what the feature adds, half of the rounds, and the flow without it. Bytes are compressed.`;
  writeFileSync(join(directory, 'features.md'), `${about}\n\n${toTable(results)}\n`);
  writeFileSync(join(directory, 'features.json'), `${JSON.stringify({ options, results }, null, 2)}\n`);
  log(`written to ${join(directory, 'features.md')} and .json`);
  return results;
}
