// The graph and the options of each page. Both applications show the same ones; `?page=` chooses.
import type { Extent, Settings, XY } from './settings';

export interface PageNode {
  id: string;
  type?: 'input' | 'output' | 'default' | 'group' | 'ports' | 'resizable';
  position: XY;
  width: number;
  height: number;
  data: { label: string };
  parentId?: string;
  extent?: 'parent' | Extent;
  expandParent?: boolean;
  origin?: [number, number];
  hidden?: boolean;
  selected?: boolean;
  draggable?: boolean;
  selectable?: boolean;
  connectable?: boolean;
  deletable?: boolean;
  focusable?: boolean;
}

export interface PageEdge {
  id: string;
  source: string;
  target: string;
  sourceHandle?: string;
  targetHandle?: string;
  selected?: boolean;
  deletable?: boolean;
  selectable?: boolean;
  reconnectable?: boolean | 'source' | 'target';
}

export interface Page {
  readonly nodes: readonly PageNode[];
  readonly edges: readonly PageEdge[];
  readonly settings: Settings;
  /** Shows the buttons of the flow. */
  readonly controls?: boolean;
  /** Shows the minimap. */
  readonly minimap?: boolean;
}

// Sizes are part of the data, so no font decides about a position.
const node = (id: string, x: number, y: number, more: Partial<PageNode> = {}): PageNode => ({
  id,
  position: { x, y },
  width: 120,
  height: 40,
  data: { label: id },
  ...more,
});
const edge = (source: string, target: string, more: Partial<PageEdge> = {}): PageEdge => ({
  id: `${source}-${target}`,
  source,
  target,
  ...more,
});

const square = [node('a', 200, 120), node('b', 440, 120), node('c', 200, 300), node('d', 440, 300)];

export const pages = {
  drag: {
    nodes: [
      node('a', 200, 120),
      node('b', 440, 120),
      node('c', 200, 260, { draggable: false }),
      node('g', 420, 260, { type: 'group', width: 260, height: 180 }),
      node('in', 20, 30, { parentId: 'g', extent: 'parent' }),
      node('grow', 100, 110, { parentId: 'g', expandParent: true }),
      node('box', 160, 420, {
        extent: [
          [100, 380],
          [360, 500],
        ],
      }),
    ],
    edges: [edge('a', 'b'), edge('a', 'c')],
    settings: {},
  },
  resize: {
    nodes: [
      node('a', 200, 120, { type: 'resizable', width: 160, height: 80 }),
      node('b', 480, 120),
      node('g', 200, 280, { type: 'resizable', width: 300, height: 200 }),
      node('in', 30, 40, { type: 'resizable', parentId: 'g', extent: 'parent' }),
      node('grow', 150, 120, { type: 'resizable', parentId: 'g', expandParent: true }),
      node('mid', 640, 340, { type: 'resizable', origin: [0.5, 0.5] }),
    ],
    edges: [edge('a', 'b')],
    settings: {},
  },
  connect: {
    nodes: [
      node('a', 160, 100, { type: 'ports' }),
      node('b', 460, 60, { type: 'ports' }),
      node('c', 460, 200, { type: 'ports' }),
      node('d', 160, 260, { type: 'ports' }),
      node('off', 460, 340, { connectable: false }),
    ],
    edges: [edge('a', 'b', { sourceHandle: 'out-1', targetHandle: 'in-1' })],
    settings: {},
  },
  reconnect: {
    nodes: [
      node('a', 160, 100, { type: 'ports' }),
      node('b', 460, 60, { type: 'ports' }),
      node('c', 460, 220, { type: 'ports' }),
      node('d', 160, 260, { type: 'ports' }),
    ],
    edges: [
      edge('a', 'b', { sourceHandle: 'out-1', targetHandle: 'in-1' }),
      edge('d', 'c', { sourceHandle: 'out-1', targetHandle: 'in-1', reconnectable: 'target' }),
    ],
    settings: { flow: { edgesReconnectable: true } },
  },
  marquee: {
    nodes: [...square, node('off', 680, 200, { selectable: false })],
    edges: [edge('a', 'c'), edge('b', 'd'), edge('c', 'd')],
    settings: { flow: { selectionOnDrag: true, panOnDrag: [1, 2] } },
  },
  selection: {
    nodes: [...square, node('off', 680, 200, { selectable: false })],
    edges: [edge('a', 'c'), edge('b', 'd'), edge('a', 'd', { selectable: false })],
    settings: {},
  },
  keyboard: {
    nodes: [
      ...square,
      node('kept', 680, 120, { deletable: false }),
      node('g', 660, 260, { type: 'group', width: 200, height: 120 }),
      node('in', 20, 40, { parentId: 'g', extent: 'parent' }),
    ],
    edges: [edge('a', 'c'), edge('b', 'd'), edge('c', 'd', { deletable: false })],
    settings: {},
  },
  viewport: { nodes: square, edges: [edge('a', 'c')], settings: {} },
  'fit-view': {
    nodes: [node('a', -300, -100), node('b', 900, 80), node('c', 200, 700), node('hidden', 3000, 0, { hidden: true })],
    edges: [edge('a', 'b')],
    settings: { flow: { fitView: true } },
    controls: true,
  },
  minimap: {
    nodes: square,
    edges: [edge('a', 'c')],
    settings: { minimap: { pannable: true, zoomable: true } },
    minimap: true,
  },
} satisfies Record<string, Page>;

export type PageName = keyof typeof pages;

export const pageNames = Object.keys(pages) as readonly PageName[];

/** What `?page=…&settings=…` asks for. */
export function pageFrom(search: string): { page: Page; settings: Settings } {
  const query = new URLSearchParams(search);
  const name = query.get('page') ?? 'drag';
  if (!(name in pages)) throw new Error(`There is no page "${name}".`);
  return {
    page: pages[name as PageName],
    settings: JSON.parse(query.get('settings') ?? '{}') as Settings,
  };
}
