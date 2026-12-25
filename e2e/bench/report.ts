// From samples to numbers, and from numbers to the JSON and the Markdown. No browser and no clock in here.
import type { Leftover, Library, Sample } from './flow-page';

/** The numbers of one scenario at one size in one library, over all rounds. Milliseconds are per step. */
export interface Cell {
  readonly scenario: string;
  readonly title: string;
  readonly size: number;
  readonly library: Library;
  /** How many pages were measured, each with the scenario once. */
  readonly rounds: number;
  /** The medians over the pages, of what `Sample` has. */
  readonly frame: number;
  readonly script: number;
  /** From the input to the painted result: the median step of a page, and of those the median over the pages. */
  readonly paint: number;
  /** 95 of 100 steps of all pages are not longer. */
  readonly paint95: number;
  /** Frames per step that were painted while the new nodes were there, but hidden: the mean of all steps. */
  readonly hiddenFrames: number;
  /** Bytes. */
  readonly heap: number;
  readonly listeners: number;
  /** Only in the leak check. */
  readonly left?: Leftover;
  /** How much `frame` differs between the pages: half of them are within this share of the median. */
  readonly spread: number;
}

export type Metric = 'frame' | 'script' | 'paint' | 'heap';

export interface Report {
  readonly date: string;
  readonly commit: string;
  /** Whether files were changed after that commit. */
  readonly modified: boolean;
  readonly machine: {
    readonly processor: string;
    readonly cores: number;
    readonly memoryGb: number;
    readonly system: string;
  };
  readonly browser: string;
  readonly versions: Readonly<Record<string, string>>;
  readonly settings: { readonly rounds: number; readonly steps: number; readonly edges: string };
  readonly cells: readonly Cell[];
  /** The scenarios of `LATENCY` with the frame rate of a screen. Older reports have none. */
  readonly latency?: readonly Cell[];
}

export interface Budgets {
  readonly relative: readonly {
    readonly scenario: string;
    readonly sizes: readonly number[];
    readonly metric: Metric;
    /** The largest share of the number of React Flow. */
    readonly max: number;
  }[];
  readonly listeners: { readonly scenario: string };
  /** The most one destroyed flow may leave behind. */
  readonly left: Leftover;
}

export interface Verdict {
  readonly budget: string;
  readonly measured: string;
  readonly met: boolean;
}

/** Two runs on one machine may differ by this share. */
export const TOLERANCE = 0.05;

/** The value below which a share of the values is. */
export function quantile(values: readonly number[], share: number): number {
  const sorted = [...values].sort((a, b) => a - b);
  const at = (sorted.length - 1) * share;
  const low = sorted[Math.floor(at)];
  const high = sorted[Math.ceil(at)];
  if (low === undefined || high === undefined) throw new Error('A quantile of no values');
  return low + (high - low) * (at - Math.floor(at));
}

const sum = (values: readonly number[]): number => values.reduce((total, value) => total + value, 0);
const median = (values: readonly number[]): number => quantile(values, 0.5);

/** The numbers of one cell from the samples of its rounds. */
export function summarise(
  { scenario, title, size, library }: Pick<Cell, 'scenario' | 'title' | 'size' | 'library'>,
  samples: readonly Sample[],
): Cell {
  const left = samples.flatMap((sample) => sample.left ?? []);
  const over = (pick: (sample: Sample) => number): number => median(samples.map(pick));
  const frame = over((sample) => sample.frame);
  return {
    scenario,
    title,
    size,
    library,
    rounds: samples.length,
    frame,
    script: over((sample) => sample.script),
    paint: over((sample) => median(sample.paints)),
    paint95: quantile(
      samples.flatMap((sample) => sample.paints),
      0.95,
    ),
    hiddenFrames: sum(samples.map((sample) => sample.hiddenFrames)) / sum(samples.map(({ paints }) => paints.length)),
    heap: over((sample) => sample.heap),
    listeners: over((sample) => sample.listeners),
    ...(left.length > 0 && {
      left: {
        bytes: median(left.map(({ bytes }) => bytes)),
        domNodes: median(left.map(({ domNodes }) => domNodes)),
        listeners: median(left.map(({ listeners }) => listeners)),
      },
    }),
    spread: over((sample) => Math.abs(sample.frame - frame)) / frame,
  };
}

const leftover = ({ bytes, domNodes, listeners }: Leftover): string =>
  `${bytes.toFixed(0)} bytes, ${domNodes.toFixed(2)} DOM nodes, ${listeners.toFixed(2)} listeners`;

const find = (cells: readonly Cell[], scenario: string, size: number, library: Library): Cell | undefined =>
  cells.find((cell) => cell.scenario === scenario && cell.size === size && cell.library === library);

/** Every budget this run has numbers for. */
export function checkBudgets(cells: readonly Cell[], budgets: Budgets): Verdict[] {
  const relative = budgets.relative.flatMap(({ scenario, sizes, metric, max }) =>
    sizes.flatMap((size): Verdict[] => {
      const own = find(cells, scenario, size, 'wireloom');
      const reference = find(cells, scenario, size, 'react-flow');
      if (!own || !reference) return [];
      const ratio = own[metric] / reference[metric];
      return [
        {
          budget: `${scenario}, ${String(size)} nodes: ${metric} at most ${max.toFixed(2)} of React Flow`,
          measured: ratio.toFixed(2),
          met: ratio <= max,
        },
      ];
    }),
  );
  const counts = cells
    .filter(({ scenario, library }) => scenario === budgets.listeners.scenario && library === 'wireloom')
    .map(({ listeners }) => listeners);
  return [
    ...relative,
    // One size says nothing about the others.
    ...(counts.length > 1
      ? [
          {
            budget: 'The same number of listeners at every size',
            measured: counts.join(', '),
            met: new Set(counts).size === 1,
          },
        ]
      : []),
    ...cells.flatMap(({ library, left }): Verdict[] =>
      left && library === 'wireloom'
        ? [
            {
              budget: `A destroyed flow leaves at most ${leftover(budgets.left)}`,
              measured: leftover(left),
              met:
                left.bytes <= budgets.left.bytes &&
                left.domNodes <= budgets.left.domNodes &&
                left.listeners <= budgets.left.listeners,
            },
          ]
        : [],
    ),
  ];
}

/** What keeps the numbers of two runs from being compared, or nothing. */
export function differences(report: Report, previous: Report): string[] {
  const parts: [string, (from: Report) => unknown][] = [
    ['machine', ({ machine }) => machine],
    ['browser', ({ browser }) => browser],
    ['settings', ({ settings }) => settings],
    ['versions', ({ versions }) => versions],
  ];
  return parts.flatMap(([name, pick]) =>
    JSON.stringify(pick(report)) === JSON.stringify(pick(previous)) ? [] : [name],
  );
}

export interface Change {
  readonly cell: Cell;
  /** The share by which each number grew. */
  readonly by: Readonly<Record<Metric, number>>;
}

/** Every cell that both runs have, and how much its numbers grew. */
export function changes(report: Report, previous: Report): Change[] {
  return report.cells.flatMap((cell): Change[] => {
    const before = find(previous.cells, cell.scenario, cell.size, cell.library);
    if (!before) return [];
    const grown = (metric: Metric): number => cell[metric] / before[metric] - 1;
    return [
      { cell, by: { frame: grown('frame'), script: grown('script'), paint: grown('paint'), heap: grown('heap') } },
    ];
  });
}

const table = (head: readonly string[], rows: readonly (readonly string[])[]): string =>
  [head, head.map(() => '---'), ...rows].map((row) => `| ${row.join(' | ')} |`).join('\n');
const ms = (value: number): string => value.toFixed(value < 10 ? 2 : value < 100 ? 1 : 0);
const mb = (value: number): string => (value / 1024 / 1024).toFixed(1);
const percent = (value: number): string => `${value >= 0 ? '+' : ''}${(value * 100).toFixed(1)} %`;

/** The scenarios that were measured with both libraries. */
const pairsOf = (cells: readonly Cell[]): { own: Cell; reference: Cell }[] =>
  cells
    .filter(({ library }) => library === 'wireloom')
    .flatMap((own) => {
      const reference = find(cells, own.scenario, own.size, 'react-flow');
      return reference ? [{ own, reference }] : [];
    });

/** The report for people. */
export function toMarkdown(report: Report, budgets: Budgets, previous?: Report): string {
  const { machine, settings, cells } = report;
  const pairs = pairsOf(cells);
  const waits = pairsOf(report.latency ?? []);
  const name = ({ scenario, size }: Cell): string => `${scenario}, ${String(size)}`;
  /** Where the reference is better, and by how much. */
  const faster = (metric: Metric, what: string): string => {
    const lost = pairs.filter(({ own, reference }) => own[metric] > reference[metric]);
    const list = lost.map(({ own, reference }) => `${name(own)} (${(own[metric] / reference[metric]).toFixed(2)})`);
    return `React Flow ${what} in ${String(lost.length)} of ${String(pairs.length)}${list.length > 0 ? `: ${list.join('; ')}` : ''}.`;
  };

  const compare = (title: string, about: string, format: (value: number) => string, pick: (cell: Cell) => number) =>
    `### ${title}\n\n${about}\n\n${table(
      ['Scenario, nodes', 'Wireloom', 'React Flow', 'Wireloom / React Flow'],
      pairs.map(({ own, reference }) => [
        name(own),
        format(pick(own)),
        format(pick(reference)),
        (pick(own) / pick(reference)).toFixed(2),
      ]),
    )}`;

  const sections = [
    `# Benchmark, ${report.date}`,
    table(
      ['', ''],
      [
        ['Commit', `${report.commit}${report.modified ? ', with changed files' : ''}`],
        [
          'Machine',
          `${machine.processor}, ${String(machine.cores)} threads, ${String(machine.memoryGb)} GB, ${machine.system}`,
        ],
        ['Browser', report.browser],
        [
          'Versions',
          Object.entries(report.versions)
            .map(([key, version]) => `${key} ${version}`)
            .join(', '),
        ],
        ['Settings', `${String(settings.rounds)} rounds, ${String(settings.steps)} steps, ${settings.edges} edges`],
      ],
    ),
    '## Against React Flow',
    pairs.length === 0
      ? 'No scenario was measured with both libraries.'
      : `${faster('frame', 'costs less per frame')} ${faster('paint', 'has painted earlier')}`,
    ...(pairs.length > 0
      ? [
          compare(
            'Frame time',
            'Processor milliseconds of the main thread per step: script, style, layout, paint and garbage collection. The budgets use it.',
            ms,
            ({ frame }) => frame,
          ),
          compare('Script', 'The JavaScript in it.', ms, ({ script }) => script),
          compare(
            'Time to paint',
            'Median milliseconds from the input event until its result is painted, with every wait for another frame. This is what a person notices.',
            ms,
            ({ paint }) => paint,
          ),
          compare('Time to paint, 95th percentile', 'Over the steps of all rounds.', ms, ({ paint95 }) => paint95),
          compare(
            'Heap',
            'MB after garbage collection, with the flow on the page (without one in the leak check).',
            mb,
            ({ heap }) => heap,
          ),
        ]
      : []),
    ...(waits.length > 0
      ? [
          `### Until new nodes are seen\n\nMedian milliseconds from the click until the nodes are painted, with the frame rate of a screen: every frame a library waits for counts in full. A hidden frame is one that was painted with the nodes there, but not to be seen.\n\n${table(
            [
              'Scenario, nodes',
              'Wireloom',
              'React Flow',
              'Wireloom / React Flow',
              'Hidden frames per step, Wireloom',
              'React Flow',
            ],
            waits.map(({ own, reference }) => [
              name(own),
              ms(own.paint),
              ms(reference.paint),
              (own.paint / reference.paint).toFixed(2),
              own.hiddenFrames.toFixed(2),
              reference.hiddenFrames.toFixed(2),
            ]),
          )}`,
        ]
      : []),
    `### Details\n\n${table(
      ['Library', 'Scenario, nodes', 'Rounds', 'Frame spread', 'Listeners', 'Left per destroyed flow'],
      cells.map((cell) => [
        cell.library,
        name(cell),
        String(cell.rounds),
        `${(cell.spread * 100).toFixed(1)} %`,
        String(cell.listeners),
        cell.left ? leftover(cell.left) : '',
      ]),
    )}`,
  ];

  const verdicts = checkBudgets(cells, budgets);
  sections.push(
    `## Budgets\n\n${
      verdicts.length === 0
        ? 'This run has no numbers for any budget.'
        : table(
            ['Budget', 'Measured', ''],
            verdicts.map(({ budget, measured, met }) => [budget, measured, met ? 'met' : '**not met**']),
          )
    }`,
  );

  if (!previous) {
    sections.push('## Against the previous run\n\nThere is no previous run.');
  } else {
    const compared = changes(report, previous);
    const other = differences(report, previous);
    const outside = compared.filter(({ by }) => Math.abs(by.frame) > TOLERANCE);
    sections.push(
      `## Against the previous run\n\n${previous.date}, commit ${previous.commit}${previous.modified ? ', with changed files' : ''}.` +
        (other.length > 0 ? ` **Not comparable: not the same ${other.join(', ')}.**` : '') +
        ` The frame time changed by more than ${String(TOLERANCE * 100)} percent in ${String(outside.length)} of ${String(compared.length)}.\n\n` +
        table(
          ['Library', 'Scenario, nodes', 'Frame', 'Script', 'Time to paint', 'Heap'],
          compared.map(({ cell, by }) => [
            cell.library,
            name(cell),
            Math.abs(by.frame) > TOLERANCE ? `**${percent(by.frame)}**` : percent(by.frame),
            percent(by.script),
            percent(by.paint),
            percent(by.heap),
          ]),
        ),
    );
  }
  return `${sections.join('\n\n')}\n`;
}
