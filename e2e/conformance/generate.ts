import { pages, type PageName } from '../../apps/reference/src/shared/pages';
import type { FlowSettings, Settings } from '../../apps/reference/src/shared/settings';
import { Random } from './random';
import type { Place, Scenario, Step } from './scenario';

type Making<Item> = (random: Random) => Item;

/** Makes a scenario of a seed: the same one for the same seed. */
export function generate(seed: number): Scenario {
  const random = new Random(seed);
  const page = random.pick(Object.keys(KINDS) as PageName[]);
  const steps = Array.from({ length: random.whole(2, 5) }, () => random.pick(KINDS[page])(random, page));
  const settings = settingsFor(random, page);
  return { name: `generated: seed ${String(seed)} on ${page}`, page, settings, steps, lenient: true };
}

type StepMaking = (random: Random, page: PageName) => Step;

const by = (random: Random, distance: number): readonly [number, number] => [
  random.whole(-distance, distance),
  random.whole(-distance, distance),
];

const pane = (random: Random): Place => ({ x: random.whole(5, 990), y: random.whole(5, 630) });
const nodeOf = (random: Random, page: PageName): Place => ({
  node: random.pick<{ id: string }>(pages[page].nodes).id,
  by: [random.whole(-50, 50), random.whole(-12, 12)],
});
const moves = (random: Random): Place[] =>
  Array.from({ length: random.whole(1, 3) }, () => ({ move: by(random, random.pick([4, 40, 200, 500])) }));
const holding = (random: Random): { holding?: string[] } => {
  const key = random.pick([null, null, null, null, 'Shift', 'Control', 'Space', 'Alt']);
  return key === null ? {} : { holding: [key] };
};
const pace = (random: Random) => ({ moves: random.whole(1, 6), rest: random.pick([0, 0, 5]) });

const click: StepMaking = (random, page) => ({
  kind: 'pointer',
  path: [random.chance(0.8) ? nodeOf(random, page) : pane(random)],
  clicks: random.pick([1, 1, 1, 2] as const),
  button: random.pick(['left', 'left', 'left', 'right'] as const),
  ...holding(random),
});
const dragNode: StepMaking = (random, page) => ({
  kind: 'pointer',
  path: [nodeOf(random, page), ...moves(random)],
  ...pace(random),
  ...holding(random),
});
const dragPane: StepMaking = (random) => ({
  kind: 'pointer',
  path: [pane(random), ...moves(random)],
  button: random.pick(['left', 'left', 'middle', 'right'] as const),
  ...pace(random),
  ...holding(random),
});
const marquee: StepMaking = (random) => ({
  kind: 'pointer',
  path: [pane(random), pane(random), pane(random)],
  ...pace(random),
  holding: ['Shift'],
});
const wheel: StepMaking = (random) => ({
  kind: 'wheel',
  at: pane(random),
  turns: Array.from({ length: random.whole(1, 3) }, () => [
    random.pick([0, 0, random.whole(-90, 90)]),
    random.whole(-160, 160),
  ]),
  ...(random.chance(0.2) ? { pinch: true } : holding(random)),
});
const keys: StepMaking = (random) => ({
  kind: 'keys',
  press: Array.from({ length: random.whole(1, 4) }, () =>
    random.pick([
      ...['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Shift+ArrowRight', 'Shift+ArrowUp'],
      ...['Tab', 'Tab', 'Shift+Tab', 'Enter', 'Escape', 'Backspace'],
    ]),
  ),
});
const resizeWindow: StepMaking = (random) => ({
  kind: 'viewport',
  width: random.whole(500, 1200),
  height: random.whole(400, 800),
});
const pinch: StepMaking = (random) => ({
  kind: 'pinch',
  at: pane(random),
  from: random.whole(60, 300),
  to: random.whole(60, 300),
  by: by(random, 60),
});

const ports = ['a', 'b', 'c', 'd'] as const;
const port = (random: Random): Place => {
  const type = random.pick(['source', 'target'] as const);
  const id = `${type === 'source' ? 'out' : 'in'}-${String(random.whole(1, 2))}`;
  return { handle: random.pick(ports), type, id, by: random.pick([[0, 0], by(random, 25)] as const) };
};
const connect: StepMaking = (random) => ({
  kind: 'pointer',
  path: [port(random), ...(random.chance(0.3) ? moves(random) : []), port(random)],
  ...pace(random),
});
const clickPort: StepMaking = (random) => ({ kind: 'pointer', path: [port(random)] });
const reconnect: StepMaking = (random) => ({
  kind: 'pointer',
  path: [
    random.pick<Place>([
      { anchor: 'a-b', end: 'source' },
      { anchor: 'a-b', end: 'target' },
      { anchor: 'd-c', end: 'target' },
    ]),
    random.chance(0.8) ? port(random) : pane(random),
  ],
  ...pace(random),
});

const controls = ['.top.left', '.top.right', '.bottom.left', '.bottom.right'] as const;
const resize: StepMaking = (random) => ({
  kind: 'pointer',
  path: [{ resize: random.pick(['a', 'g', 'in', 'mid']), control: random.pick(controls) }, ...moves(random)],
  ...pace(random),
});
const zoomButton: StepMaking = (random) => ({
  kind: 'pointer',
  path: [{ part: random.pick(['zoomin', 'zoomout', 'fitview'] as const) }],
});
const minimap: StepMaking = (random) => ({
  kind: 'pointer',
  path: [{ part: 'minimap', by: by(random, 30) }, { move: by(random, 40) }],
  ...pace(random),
});
const minimapWheel: StepMaking = (random) => ({
  kind: 'wheel',
  at: { part: 'minimap' },
  turns: [[0, random.whole(-160, 160)]],
});

/** What can happen on each page. One that is listed twice happens more often. */
const KINDS: Readonly<Record<PageName, readonly StepMaking[]>> = {
  drag: [dragNode, dragNode, dragNode, click, dragPane, wheel],
  resize: [resize, resize, resize, dragNode, wheel],
  connect: [connect, connect, clickPort, clickPort, click, wheel, dragPane],
  reconnect: [reconnect, reconnect, connect, dragNode],
  marquee: [marquee, dragPane, dragPane, dragNode, click, wheel],
  selection: [click, click, click, marquee, keys, dragNode],
  keyboard: [keys, keys, click, dragNode, marquee],
  viewport: [dragPane, dragPane, wheel, wheel, pinch, resizeWindow, dragNode],
  'fit-view': [zoomButton, zoomButton, dragPane, wheel, dragNode, resizeWindow],
  minimap: [minimap, minimap, minimapWheel, dragNode, dragPane],
};

const EXTENT: Making<[[number, number], [number, number]]> = (random) => [
  [random.whole(-400, 100), random.whole(-300, 60)],
  [random.whole(900, 1500), random.whole(600, 1200)],
];
const flag: Making<boolean> = (random) => random.chance(0.5);

/** The options a page may get, each with how a value for it is made. */
const OPTIONS: { readonly [Option in keyof FlowSettings]?: Making<NonNullable<FlowSettings[Option]>> } = {
  defaultViewport: (random) => ({
    x: random.whole(-80, 80),
    y: random.whole(-80, 80),
    zoom: random.pick([0.5, 0.75, 1, 1.25, 2]),
  }),
  minZoom: (random) => random.pick([0.2, 0.5, 0.8]),
  maxZoom: (random) => random.pick([1, 1.5, 4]),
  translateExtent: EXTENT,
  panOnDrag: (random) => random.pick([true, false, [0, 1], [1, 2]]),
  panOnScroll: flag,
  panOnScrollMode: (random) => random.pick(['free', 'vertical', 'horizontal']),
  zoomOnScroll: flag,
  zoomOnDoubleClick: flag,
  paneDragThreshold: (random) => random.whole(0, 12),
  nodeOrigin: (random) =>
    random.pick<[number, number]>([
      [0.5, 0.5],
      [1, 0],
    ]),
  nodeExtent: EXTENT,
  nodesDraggable: flag,
  nodeDragThreshold: (random) => random.whole(1, 12),
  snapToGrid: flag,
  snapGrid: (random) => [random.whole(5, 40), random.whole(5, 40)],
  autoPanOnNodeDrag: flag,
  autoPanSpeed: (random) => random.whole(3, 25),
  selectNodesOnDrag: flag,
  elementsSelectable: flag,
  selectionOnDrag: flag,
  selectionMode: (random) => random.pick(['partial', 'full']),
  connectionMode: (random) => random.pick(['strict', 'loose']),
  connectionRadius: (random) => random.whole(0, 60),
};

function settingsFor(random: Random, page: PageName): Settings {
  const names = Object.keys(OPTIONS) as (keyof typeof OPTIONS)[];
  const chosen = Array.from({ length: random.whole(0, 3) }, () => random.pick(names));
  const flow = Object.fromEntries(chosen.map((name) => [name, OPTIONS[name]?.(random)])) as FlowSettings;
  return {
    flow,
    ...(page === 'connect' && random.chance(0.2) ? { rule: random.pick(['none', 'only-to-c'] as const) } : {}),
    ...(page === 'resize' && random.chance(0.3) ? { resizer: { keepAspectRatio: true } } : {}),
    ...(page === 'minimap' && random.chance(0.3) ? { minimap: { inversePan: true } } : {}),
  };
}
