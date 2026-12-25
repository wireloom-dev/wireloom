import type { Browser } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { cpus, release, totalmem, type } from 'node:os';
import { join, resolve } from 'node:path';
import budgets from './budgets.json' with { type: 'json' };
import { FlowPage, LIBRARIES, type Sample } from './flow-page';
import type { Options } from './options';
import { checkBudgets, summarise, toMarkdown, type Budgets, type Cell, type Report } from './report';
import { LATENCY, SCENARIOS, type Scenario } from './scenarios';

const root = resolve(import.meta.dirname, '../..');
const git = (...args: string[]): string => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();

function versionOf(directory: string): string {
  return (JSON.parse(readFileSync(join(root, directory, 'package.json'), 'utf8')) as { version: string }).version;
}

/** The newest report in a directory. The names start with the date. */
function readPrevious(directory: string): Report | undefined {
  const last = readdirSync(directory)
    .filter((name) => name.endsWith('.json'))
    .sort()
    .at(-1);
  return last === undefined ? undefined : (JSON.parse(readFileSync(join(directory, last), 'utf8')) as Report);
}

/** How often the gate measures again what was over its limit. */
const ROUNDS_TO_BE_SURE = 7;

/** Pages of a latency per round: one step each, and a frame more or less is a large part of it. */
const LATENCY_PAGES = 3;

interface Setting {
  readonly browser: Browser;
  readonly url: string;
  readonly options: Options;
  /** As in `FlowPageOptions`. */
  readonly afterObservers: boolean;
}

/** The sizes to measure a scenario at. For the gate they are those budgets.json has a limit for. */
function sizesOf(
  scenario: Scenario,
  { gate, sizes }: Options,
  limits: Budgets,
): { scenario: Scenario; size: number }[] {
  const limited = limits.relative
    .filter((budget) => budget.scenario === scenario.name)
    .flatMap(({ measured }) => Object.keys(measured).map(Number));
  // The leak check has one size of its own, and a limit that is no ratio.
  const wanted = gate ? (limited.length > 0 ? [...new Set(limited)] : (scenario.sizes ?? [])) : sizes;
  return wanted.filter((size) => scenario.sizes?.includes(size) ?? true).map((size) => ({ scenario, size }));
}

/**
 * The numbers of some scenarios at some sizes. Every sample comes from a page of its own. The libraries take turns,
 * and who is first changes with every round, so whatever else the machine does meets both.
 */
async function measureAll(
  { browser, url, options, afterObservers }: Setting,
  cells: readonly { scenario: Scenario; size: number }[],
  rounds: number,
  log: (round: number) => void,
): Promise<Cell[]> {
  const samples = new Map<string, Sample[]>();
  for (let round = 0; round < rounds; round++) {
    for (const { scenario, size } of cells) {
      for (const library of round % 2 === 0 ? LIBRARIES : [...LIBRARIES].reverse()) {
        const { graph, view, culled = false } = scenario;
        const { edges } = options;
        const page = { library, size, graph, view, edges, culled, afterObservers };
        const flow = await FlowPage.open(browser, url, page);
        const sample = await scenario.run(flow, options.steps);
        await flow.close();
        const key = [scenario.name, size, library].join();
        samples.set(key, [...(samples.get(key) ?? []), sample]);
      }
    }
    log(round + 1);
  }
  return cells.flatMap(({ scenario, size }) =>
    LIBRARIES.map((library) =>
      summarise(
        { scenario: scenario.name, title: scenario.title, size, library },
        samples.get([scenario.name, size, library].join()) ?? [],
      ),
    ),
  );
}

/**
 * Measures, writes `<date>.json` and `<date>.md`, and returns the report.
 */
export async function runBenchmark(
  browser: Browser,
  url: string,
  options: Options,
  log: (line: string) => void,
  limits = budgets as Budgets,
): Promise<{ report: Report; markdown: string; over: string[] }> {
  const isChosen = ({ name }: Scenario): boolean => options.scenarios.includes(name);
  const chosen = SCENARIOS.filter(isChosen).flatMap((scenario) => sizesOf(scenario, options, limits));
  const setting: Setting = { browser, url, options, afterObservers: false };
  let cells = await measureAll(setting, chosen, options.rounds, (round) => {
    log(`round ${String(round)} of ${String(options.rounds)} is done`);
  });

  // The median of a few pages is now and then far off. Twice in a row, the second time with more pages, is no chance.
  const doubts = options.gate ? checkBudgets(cells, limits).filter(({ met }) => !met) : [];
  if (doubts.length > 0) {
    log(`over the limit, measured again: ${doubts.map(({ budget, measured }) => `${budget} ${measured}`).join('; ')}`);
    const isIn = (list: readonly Pick<Cell, 'scenario' | 'size'>[], name: string, size: number): boolean =>
      list.some((cell) => cell.scenario === name && cell.size === size);
    const doubted = doubts.flatMap((verdict) => verdict.cells);
    const again = await measureAll(
      setting,
      chosen.filter(({ scenario, size }) => isIn(doubted, scenario.name, size)),
      ROUNDS_TO_BE_SURE,
      () => undefined,
    );
    cells = cells.map(
      (cell) =>
        again.find(
          ({ scenario, size, library }) => scenario === cell.scenario && size === cell.size && library === cell.library,
        ) ?? cell,
    );
  }

  const waits = LATENCY.filter(isChosen).flatMap((scenario) =>
    options.latencySizes.map((size) => ({ scenario, size })),
  );
  let latency: Cell[] = [];
  if (waits.length > 0) {
    // Without the arguments of settings.ts a frame starts when a screen would show the next one.
    const paced = await browser.browserType().launch({ args: [] });
    latency = await measureAll(
      { browser: paced, url, options, afterObservers: true },
      waits,
      options.rounds * LATENCY_PAGES,
      () => undefined,
    );
    await paced.close();
    log('the latency is measured');
  }

  const date = new Date().toISOString();
  const report: Report = {
    date,
    commit: git('rev-parse', '--short=12', 'HEAD'),
    modified: git('status', '--porcelain') !== '',
    machine: {
      processor: cpus()[0]?.model.trim() ?? 'unknown',
      cores: cpus().length,
      memoryGb: Math.round(totalmem() / 1024 ** 3),
      system: `${type()} ${release()}`,
    },
    browser: `Chromium ${browser.version()}`,
    versions: {
      '@angular/core': versionOf('node_modules/@angular/core'),
      '@xyflow/react': versionOf('apps/bench/node_modules/@xyflow/react'),
      react: versionOf('apps/bench/node_modules/react'),
    },
    settings: { rounds: options.rounds, steps: options.steps, edges: options.edges },
    cells,
    latency,
    ...(doubts.length > 0 && { repeated: doubts.map(({ budget, measured }) => `${budget} ${measured}`) }),
  };

  const directory = resolve(root, options.directory);
  mkdirSync(directory, { recursive: true });
  const markdown = toMarkdown(report, limits, readPrevious(directory));
  const file = join(directory, date.replaceAll(':', '-'));
  writeFileSync(`${file}.json`, `${JSON.stringify(report, null, 2)}\n`);
  writeFileSync(`${file}.md`, markdown);
  log(`written to ${file}.md and .json`);
  const over = checkBudgets(cells, limits).filter(({ met }) => !met);
  return {
    report,
    markdown,
    over: over.map(({ budget, measured, limit }) => `${budget}: ${measured}, and the limit is ${limit}`),
  };
}
