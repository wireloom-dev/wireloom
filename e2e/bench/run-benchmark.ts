import type { Browser } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { cpus, release, totalmem, type } from 'node:os';
import { join, resolve } from 'node:path';
import budgets from './budgets.json' with { type: 'json' };
import { FlowPage, LIBRARIES, type Sample } from './flow-page';
import type { Options } from './options';
import { checkBudgets, summarise, toMarkdown, type Budgets, type Report } from './report';
import { SCENARIOS } from './scenarios';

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

/**
 * Measures, writes `<date>.json` and `<date>.md`, and returns the report.
 *
 * Every number comes from a page of its own. The libraries take turns, and who is first changes with every round,
 * so whatever else the machine does meets both.
 */
export async function runBenchmark(
  browser: Browser,
  url: string,
  options: Options,
  log: (line: string) => void,
): Promise<{ report: Report; markdown: string; budgetsMet: boolean }> {
  const chosen = SCENARIOS.filter(({ name }) => options.scenarios.includes(name));
  const cells = chosen.flatMap((scenario) =>
    options.sizes.filter((size) => scenario.sizes?.includes(size) ?? true).map((size) => ({ scenario, size })),
  );
  const samples = new Map<string, Sample[]>();
  for (let round = 0; round < options.rounds; round++) {
    for (const { scenario, size } of cells) {
      for (const library of round % 2 === 0 ? LIBRARIES : [...LIBRARIES].reverse()) {
        const { graph, view, culled = false } = scenario;
        const { edges } = options;
        const flow = await FlowPage.open(browser, url, { library, size, graph, view, edges, culled });
        const sample = await scenario.run(flow, options.steps);
        await flow.close();
        const key = [scenario.name, size, library].join();
        samples.set(key, [...(samples.get(key) ?? []), sample]);
      }
    }
    log(`round ${String(round + 1)} of ${String(options.rounds)} is done`);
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
    cells: cells.flatMap(({ scenario, size }) =>
      LIBRARIES.map((library) =>
        summarise(
          { scenario: scenario.name, title: scenario.title, size, library },
          samples.get([scenario.name, size, library].join()) ?? [],
        ),
      ),
    ),
  };

  const directory = resolve(root, options.directory);
  mkdirSync(directory, { recursive: true });
  const markdown = toMarkdown(report, budgets as Budgets, readPrevious(directory));
  const file = join(directory, date.replaceAll(':', '-'));
  writeFileSync(`${file}.json`, `${JSON.stringify(report, null, 2)}\n`);
  writeFileSync(`${file}.md`, markdown);
  log(`written to ${file}.md and .json`);
  return { report, markdown, budgetsMet: checkBudgets(report.cells, budgets as Budgets).every(({ met }) => met) };
}
