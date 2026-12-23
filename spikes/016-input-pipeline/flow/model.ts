/** The smallest flow the gestures need. Stands in for the store and the transactions of WP-001. */
import { computed, signal } from '@angular/core';
import type { KeySample, Point } from '../input/types';

export interface Viewport {
  readonly x: number;
  readonly y: number;
  readonly zoom: number;
}
export interface FlowNode {
  readonly id: string;
  readonly position: Point;
  readonly type?: 'input' | 'output' | 'default';
  readonly label?: string;
  readonly selected?: boolean;
  readonly draggable?: boolean;
  readonly selectable?: boolean;
  readonly deletable?: boolean;
  readonly connectable?: boolean;
  readonly hidden?: boolean;
  /** A CSS selector (xyflow markup), or `true` for an `afDragHandle` element. */
  readonly dragHandle?: string | true;
  readonly content?: 'handle' | 'inputs' | 'flow';
  readonly className?: string;
  readonly background?: string;
}
export interface FlowEdge {
  readonly id: string;
  readonly source: string;
  readonly target: string;
}
export interface HandleRef {
  readonly nodeId: string;
  readonly handleId: string | null;
  readonly type: 'source' | 'target';
}
export interface Connection {
  readonly from: HandleRef;
  readonly fromPoint: Point;
  readonly to: Point;
  readonly toHandle: HandleRef | null;
  readonly isValid: boolean | null;
}
export interface Rect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface FlowOptions {
  readonly panOnDrag: boolean | readonly number[];
  readonly selectionOnDrag: boolean;
  readonly panOnScroll: boolean;
  readonly zoomOnScroll: boolean;
  readonly zoomOnPinch: boolean;
  readonly minZoom: number;
  readonly maxZoom: number;
  readonly nodeDragThreshold: number;
  readonly connectionDragThreshold: number;
  readonly paneClickDistance: number;
  readonly connectionRadius: number;
  readonly connectOnClick: boolean;
  readonly autoPanOnNodeDrag: boolean;
  readonly autoPanOnConnect: boolean;
  readonly autoPanSpeed: number;
  readonly selectionKey: string;
  readonly multiSelectionKeys: readonly string[];
  readonly deleteKey: string;
  readonly panActivationKey: string;
  readonly keyScope: 'document' | 'element';
  /** Write the viewport transform in the event handler, before change detection. */
  readonly directTransform: boolean;
}

export const DEFAULT_OPTIONS: FlowOptions = {
  panOnDrag: true,
  selectionOnDrag: false,
  panOnScroll: false,
  zoomOnScroll: true,
  zoomOnPinch: true,
  minZoom: 0.5,
  maxZoom: 2,
  nodeDragThreshold: 1,
  connectionDragThreshold: 1,
  paneClickDistance: 1,
  connectionRadius: 20,
  connectOnClick: true,
  autoPanOnNodeDrag: true,
  autoPanOnConnect: true,
  autoPanSpeed: 15,
  selectionKey: 'Shift',
  multiSelectionKeys: ['Control', 'Meta'],
  deleteKey: 'Backspace',
  panActivationKey: ' ',
  keyScope: 'document',
  directTransform: true,
};

export const NODE_WIDTH = 150;
export const NODE_HEIGHT = 40;

export const handlesOf = (node: FlowNode): readonly { ref: HandleRef; at: Point }[] => {
  const x = node.position.x + NODE_WIDTH / 2;
  const handle = (type: HandleRef['type'], y: number) => ({ ref: { nodeId: node.id, handleId: null, type }, at: { x, y } });
  return [
    ...(node.type === 'output' ? [] : [handle('source', node.position.y + NODE_HEIGHT)]),
    ...(node.type === 'input' ? [] : [handle('target', node.position.y)]),
  ];
};

export class FlowModel {
  readonly nodes = signal<readonly FlowNode[]>([]);
  readonly edges = signal<readonly FlowEdge[]>([]);
  readonly viewport = signal<Viewport>({ x: 0, y: 0, zoom: 1 });
  readonly options = signal<FlowOptions>(DEFAULT_OPTIONS);
  readonly size = signal({ width: 800, height: 600 });
  readonly marquee = signal<Rect | null>(null);
  readonly lasso = signal<readonly Point[]>([]);
  readonly connection = signal<Connection | null>(null);
  readonly clickStart = signal<HandleRef | null>(null);
  readonly nodesSelectionActive = signal(false);
  private readonly pressed = signal<ReadonlySet<string>>(new Set());
  readonly selectionKeyPressed = computed(() => this.pressed().has(this.options().selectionKey));
  readonly panKeyPressed = computed(() => this.pressed().has(this.options().panActivationKey));
  private readonly multiKeyPressed = computed(() => this.options().multiSelectionKeys.some((k) => this.pressed().has(k)));

  emit: (name: string, payload?: unknown) => void = () => undefined;
  writeViewport: (viewport: Viewport) => void = () => undefined;

  constructor(init: { nodes?: readonly FlowNode[]; edges?: readonly FlowEdge[]; options?: Partial<FlowOptions>; viewport?: Viewport } = {}) {
    this.nodes.set(init.nodes ?? []);
    this.edges.set(init.edges ?? []);
    this.options.set({ ...DEFAULT_OPTIONS, ...init.options });
    if (init.viewport) this.viewport.set(init.viewport);
  }

  node(id: string): FlowNode | undefined {
    return this.nodes().find((n) => n.id === id);
  }
  toFlow({ x, y }: Point): Point {
    const v = this.viewport();
    return { x: (x - v.x) / v.zoom, y: (y - v.y) / v.zoom };
  }
  setViewport(viewport: Viewport): void {
    this.viewport.set(viewport);
    if (this.options().directTransform) this.writeViewport(viewport);
  }
  panBy(x: number, y: number): void {
    const v = this.viewport();
    this.setViewport({ ...v, x: v.x + x, y: v.y + y });
  }
  /** Zooms so that the flow point `anchor` ends up at the container point `at`. */
  zoomTo(zoom: number, anchor: Point, at: Point): void {
    const { minZoom, maxZoom } = this.options();
    const next = Math.min(maxZoom, Math.max(minZoom, zoom));
    this.setViewport({ x: at.x - anchor.x * next, y: at.y - anchor.y * next, zoom: next });
  }

  update(ids: ReadonlySet<string>, change: (node: FlowNode) => Partial<FlowNode>): void {
    this.nodes.update((nodes) => nodes.map((n) => (ids.has(n.id) ? { ...n, ...change(n) } : n)));
  }
  /** Selects exactly the given nodes. */
  selectOnly(ids: ReadonlySet<string>): void {
    if (this.nodes().every((n) => !!n.selected === ids.has(n.id))) return;
    this.nodes.update((nodes) => nodes.map((n) => (!!n.selected === ids.has(n.id) ? n : { ...n, selected: ids.has(n.id) })));
  }
  selectNode(id: string): void {
    const node = this.node(id);
    if (!node || node.selectable === false) return;
    this.nodesSelectionActive.set(false);
    if (!this.multiKeyPressed()) this.selectOnly(new Set([id]));
    else this.update(new Set([id]), (n) => ({ selected: !n.selected }));
  }
  selectedIds(): Set<string> {
    return new Set(this.nodes().filter((n) => n.selected).map((n) => n.id));
  }
  addEdge(source: string, target: string): void {
    const id = `xy-edge__${source}-${target}`;
    if (this.edges().some((e) => e.source === source && e.target === target)) return;
    this.edges.update((edges) => [...edges, { id, source, target }]);
  }
  paneClick(): void {
    if (this.clickStart()) {
      this.emit('click-connect-end', { isValid: null, toNode: null, toHandle: null, toPosition: null });
      this.clickStart.set(null);
    }
    this.emit('pane-click');
    this.selectOnly(new Set());
    this.nodesSelectionActive.set(false);
  }

  releaseKeys(): void {
    this.pressed.set(new Set());
  }
  key(sample: KeySample): void {
    const pressed = new Set(this.pressed());
    if (sample.type === 'up') pressed.delete(sample.key);
    else if (!sample.inInput) pressed.add(sample.key);
    this.pressed.set(pressed);
    if (sample.type === 'up' || sample.inInput || sample.repeat) return;
    if (sample.key === 'Enter' && sample.target?.owner?.kind === 'node') this.selectNode(sample.target.owner.id);
    if (sample.key !== this.options().deleteKey) return;
    const doomed = new Set(this.nodes().filter((n) => n.selected && n.deletable !== false).map((n) => n.id));
    if (!doomed.size) return;
    // Backspace would navigate back in WebKit.
    sample.preventDefault();
    this.nodes.update((nodes) => nodes.filter((n) => !doomed.has(n.id)));
    this.edges.update((edges) => edges.filter((e) => !doomed.has(e.source) && !doomed.has(e.target)));
    this.nodesSelectionActive.set(false);
  }
}
