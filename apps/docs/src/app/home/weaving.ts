// What the loom of the home page holds: its nodes and threads as signals, and the cloth that follows from them.
import { Injectable, computed, signal } from '@angular/core';
import { Position, type Edge, type Node, type NodeHandle } from '@wireloom/core';
import { DRAFTS, DRAFT_SIZE, weaveCloth, type Draft } from './cloth';

export type BobbinNode = Node<{ name: string; color: string }, 'bobbin'>;
export type DraftNode = Node<{ cells: Draft }, 'draft'>;
export type ClothNode = Node<Record<string, never>, 'cloth'>;
export type LoomNode = BobbinNode | DraftNode | ClothNode;

/** Beside the text, or below it on a narrow screen. */
export type Shape = 'wide' | 'tall';

const YARNS = [
  { id: 'madder', name: 'Madder', color: '#ff5f42' },
  { id: 'weld', name: 'Weld', color: '#ffc24a' },
  { id: 'woad', name: 'Woad', color: '#22b8b4' },
  { id: 'cochineal', name: 'Cochineal', color: '#ff86ad' },
  { id: 'linen', name: 'Linen', color: '#f4ecff' },
];

const twill = DRAFTS[2]?.draft ?? [];

const SHAPES = {
  wide: {
    frame: { width: 800, height: 710 },
    bobbin: { width: 152, height: 84, at: (index: number) => ({ x: index % 2 === 0 ? 0 : 34, y: 8 + index * 112 }) },
    draft: { width: 178, height: 252, at: { x: 214, y: 424 } },
    cloth: { width: 372, height: 648, at: { x: 424, y: 8 } },
    out: Position.Right,
    in: Position.Left,
  },
  tall: {
    frame: { width: 372, height: 640 },
    bobbin: { width: 68, height: 92, at: (index: number) => ({ x: index * 76, y: index % 2 === 0 ? 316 : 336 }) },
    draft: { width: 372, height: 132, at: { x: 0, y: 492 } },
    cloth: { width: 372, height: 236, at: { x: 0, y: 0 } },
    out: Position.Top,
    in: Position.Bottom,
  },
} as const;

/** Where the threads reach the cloth, as a share of its side. */
export const CLOTH_INPUTS = [
  { id: 'warp', label: 'Warp', at: { wide: 0.2, tall: 0.22 } },
  { id: 'weft', label: 'Weft', at: { wide: 0.48, tall: 0.6 } },
  { id: 'draft', label: 'Draft', at: { wide: 0.84, tall: 0.9 } },
] as const;

/** The size and the handles are given, so the server draws the threads too. */
function nodesFor(shape: Shape): LoomNode[] {
  const { bobbin, draft, cloth, out, in: into } = SHAPES[shape];
  const source = (size: { width: number; height: number }): NodeHandle[] => [
    shape === 'wide'
      ? { type: 'source', position: out, x: size.width, y: size.height / 2 }
      : { type: 'source', position: out, x: size.width / 2, y: 0 },
  ];
  return [
    ...YARNS.map(({ id, name, color }, index): BobbinNode => ({
      id,
      type: 'bobbin',
      data: { name, color },
      position: bobbin.at(index),
      width: bobbin.width,
      height: bobbin.height,
      sourcePosition: out,
      handles: source(bobbin),
      ariaLabel: `${name} yarn`,
    })),
    {
      id: 'draft',
      type: 'draft',
      data: { cells: twill },
      position: draft.at,
      width: draft.width,
      height: draft.height,
      sourcePosition: out,
      handles:
        shape === 'wide' ? source(draft) : [{ type: 'source', position: out, x: draft.width * 0.9, y: 0 }],
      ariaLabel: 'Draft of the weave',
    },
    {
      id: 'cloth',
      type: 'cloth',
      data: {},
      position: cloth.at,
      width: cloth.width,
      height: cloth.height,
      targetPosition: into,
      handles: CLOTH_INPUTS.map(({ id, at }) => ({
        id,
        type: 'target' as const,
        position: into,
        x: shape === 'wide' ? 0 : cloth.width * at.tall,
        y: shape === 'wide' ? cloth.height * at.wide : cloth.height,
      })),
      ariaLabel: 'The cloth',
    },
  ];
}

const thread = (source: string, targetHandle: string): Edge => ({
  id: `${source}-${targetHandle}`,
  type: 'thread',
  source,
  target: 'cloth',
  targetHandle,
});

const THREADS = [
  thread('madder', 'warp'),
  thread('weld', 'warp'),
  thread('woad', 'weft'),
  thread('cochineal', 'weft'),
  thread('draft', 'draft'),
];

@Injectable()
export class Weaving {
  readonly shape = signal<Shape>('wide');
  readonly frame = computed(() => SHAPES[this.shape()].frame);
  readonly nodes = signal<LoomNode[]>(nodesFor('wide'));
  readonly edges = signal<Edge[]>(THREADS);

  readonly cells = computed(() => {
    const node = this.nodes().find((candidate) => candidate.type === 'draft');
    return node?.type === 'draft' ? node.data.cells : [];
  });

  // The colors as text: they are equal while a node is only dragged, so nothing is woven again.
  private readonly warp = computed(() => this.yarnsOf('warp'));
  private readonly weft = computed(() => this.yarnsOf('weft'));
  private readonly drafted = computed(() => this.edges().some((edge) => edge.targetHandle === 'draft'));

  /** Without a draft the threads still cross, one over one. */
  readonly cloth = computed(() =>
    weaveCloth(
      this.drafted() ? this.cells() : (DRAFTS[0]?.draft ?? []),
      this.warp().split(' ').filter(Boolean),
      this.weft().split(' ').filter(Boolean),
    ),
  );

  /** Puts everything back, in the shape that fits the screen. */
  thread(shape: Shape = this.shape()): void {
    this.shape.set(shape);
    this.nodes.set(nodesFor(shape));
    this.edges.set(THREADS);
  }

  paint(cells: Draft): void {
    this.nodes.update((nodes) =>
      nodes.map((node) => (node.type === 'draft' ? { ...node, data: { cells: cells.slice(0, DRAFT_SIZE ** 2) } } : node)),
    );
  }

  dye(id: string, color: string): void {
    this.nodes.update((nodes) =>
      nodes.map((node) => (node.id === id && node.type === 'bobbin' ? { ...node, data: { ...node.data, color } } : node)),
    );
  }

  private yarnsOf(input: string): string {
    const colors = new Map(this.nodes().map((node) => [node.id, node.type === 'bobbin' ? node.data.color : '']));
    return this.edges()
      .filter((edge) => edge.targetHandle === input)
      .map((edge) => colors.get(edge.source) ?? '')
      .join(' ');
  }
}
