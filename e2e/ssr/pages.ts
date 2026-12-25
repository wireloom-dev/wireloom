import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/** x, y, width and height in the coordinates of the flow. */
type Box = readonly [number, number, number, number];

/** A page of apps/ssr-fixture, with what its server HTML has to show. */
export interface FixturePage {
  readonly name: string;
  /** The nodes of each flow, in the order of the page. */
  readonly nodes: readonly Box[];
  /** How many edges each flow draws. */
  readonly edges: number;
  /** How many flows the page has, one after the other. */
  readonly flows: number;
  /** The texts of the portals, by layer. */
  readonly portals?: Readonly<Record<string, readonly string[]>>;
}

const graph: Pick<FixturePage, 'nodes' | 'edges'> = {
  nodes: [
    [200, 0, 150, 40],
    [0, 120, 150, 40],
    [400, 120, 120, 50],
    [0, 240, 220, 120],
    [30, 280, 150, 40],
    [400, 300, 150, 40],
  ],
  edges: 5,
};
const tasks: Pick<FixturePage, 'nodes' | 'edges'> = {
  nodes: [
    [0, 0, 140, 50],
    [280, 120, 140, 50],
    [560, 0, 140, 50],
  ],
  edges: 2,
};

/** The pages that say the size of everything, so the server can draw all of it. */
export const SIZED_PAGES: readonly FixturePage[] = [
  { name: 'sized', flows: 1, ...graph },
  { name: 'two-flows', flows: 2, ...graph },
  {
    name: 'custom',
    flows: 1,
    nodes: [
      [0, 0, 160, 60],
      [260, 90, 160, 60],
      [520, 0, 160, 60],
    ],
    edges: 2,
  },
  {
    name: 'portals',
    flows: 1,
    nodes: [
      [0, 0, 140, 50],
      [380, 0, 140, 50],
      [380, 160, 140, 50],
    ],
    edges: 2,
    portals: {
      'viewport-back': ['Behind the edges'],
      'viewport-front': ['In front of the nodes'],
      'edge-labels': [
        'Label of a-b',
        'Free label of a-b',
        'Tool of a-b: 0',
        'Label of a-c',
        'Free label of a-c',
        'Tool of a-c: 0',
      ],
      root: ['Tool of a: 0', 'Tool of b: 0', 'Tool of c: 0', 'Toolbar of two nodes'],
    },
  },
  {
    name: 'plain-portal',
    flows: 1,
    nodes: [
      [0, 0, 150, 40],
      [260, 120, 150, 40],
    ],
    edges: 0,
    portals: { 'viewport-front': ['In front of the nodes'] },
  },
  {
    name: 'components',
    flows: 1,
    nodes: [
      [0, 0, 160, 60],
      [260, 120, 150, 40],
    ],
    edges: 1,
  },
  { name: 'headless', flows: 1, ...tasks, portals: { 'edge-labels': ['one-two', 'two-three'] } },
  {
    name: 'headless-components',
    flows: 1,
    ...tasks,
    portals: { 'edge-labels': ['Tool of the edge: 0'], root: ['Tool of one', 'Tool of two', 'Tool of three'] },
  },
];

/** The pages that say no size: only a browser can show them. */
export const MEASURED_PAGES = ['measured', 'measured-toolbar', 'headless-measured'] as const;

/** Each of these flows is there by itself and below a provider. */
const both = (name: string): string[] => [`culled-${name}`, `provided-${name}`];

/** Flows larger than their container that render only what is in view, see `culled` in the routes of the fixture. */
export const CULLED_PAGES: readonly string[] = [
  ...['sized', 'viewport', 'bound', 'fit', 'custom', 'parts'].flatMap(both),
  'culled-headless',
  'culled-declared',
];
/** The same without a size of the container. The browser adds what is in view once it has measured. */
export const CULLED_MEASURED_PAGES: readonly string[] = ['measured', 'measured-viewport', 'measured-fit'].flatMap(both);

/** Every page of the fixture that is one flow or more and hydrates at once, and the start page. */
export const PAGES: readonly string[] = [
  '',
  ...SIZED_PAGES.map(({ name }) => name),
  ...MEASURED_PAGES,
  ...CULLED_PAGES,
  ...CULLED_MEASURED_PAGES,
];

/** Pages of which a part waits, so that never everything has hydrated: `deferred.spec.ts` and `parts.spec.ts`. */
export const DEFERRED_PAGES = [
  'deferred',
  'deferred-flows',
  'deferred-parts',
  'deferred-headless-parts',
  'deferred-portal',
] as const;

/** The registry `pnpm examples:generate` writes, from which the fixture has its routes to the example pages too. */
const registry = fileURLToPath(new URL('../../apps/examples/src/app/examples.generated.ts', import.meta.url));

/** The addresses of all entries of the registry, so that a new page is opened without anybody saying so. */
function readRegistry(): string[] {
  const [examples = '', tests = ''] = readFileSync(registry, 'utf8').split(/^ {2}tests: /m);
  const entries = (part: string) => [...part.matchAll(/\{ group: '([^']+)', name: '([^']+)'/g)];
  return [
    ...entries(examples).map(([, , name = '']) => `examples/${name}`),
    ...entries(tests).map(([, group = '', name = '']) => `tests/generic/${group}/${name}`),
  ];
}
export const EXAMPLES: readonly string[] = readRegistry();

/** What a page of its own address and its prerendered copy are called. */
export const MODES = [
  { mode: 'server-rendered', context: 'ssr', base: '/' },
  { mode: 'prerendered', context: 'ssg', base: '/static/' },
] as const;
