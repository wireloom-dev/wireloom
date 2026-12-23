// The primitives of the spike: one template for every backend. Which layer draws is a provider.
import { NgTemplateOutlet } from '@angular/common';
import {
  Component,
  computed,
  contentChild,
  DestroyRef,
  ElementRef,
  inject,
  input,
  model,
  signal,
  untracked,
  viewChild,
  afterNextRender,
  afterRenderEffect,
  type Signal,
  type TemplateRef,
  type WritableSignal,
} from '@angular/core';
import { EdgeLayer, type EdgeRenderer, type FlowEdge, type LayerView } from './edge-layer';
import { segments, toPath } from './geometry';
import { createScene, GridHits, HIDDEN, SELECTED, type EdgeScene } from './scene';

export interface FlowNode {
  readonly id: string;
  readonly position: Readonly<{ x: number; y: number }>;
}
export const NODE_WIDTH = 100;
export const NODE_HEIGHT = 36;
/** Below this zoom a node is a few pixels of text: nobody edits it. */
export const PROXY_ZOOM = 0.5;

interface NodeRecord {
  readonly id: string;
  readonly position: WritableSignal<FlowNode['position']>;
  readonly edges: number[];
}
export interface EdgeRecord {
  readonly data: FlowEdge;
  readonly source: NodeRecord;
  readonly target: NodeRecord;
  readonly curves: WritableSignal<number[]>;
  readonly d: Signal<string>;
  readonly selected: WritableSignal<boolean>;
  readonly custom: boolean;
  /** Index in the layer's scene, or -1 for an edge that stays in SVG. */
  gpu: number;
}

const route = (kind: string, a: FlowNode['position'], b: FlowNode['position']) =>
  segments(kind, a.x + NODE_WIDTH, a.y + NODE_HEIGHT / 2, b.x, b.y + NODE_HEIGHT / 2);

@Component({
  selector: 'spike-flow',
  imports: [NgTemplateOutlet],
  host: { '(click)': 'paneClick($event)' },
  template: `
    @if (takenOver()) {
      <canvas #edgeCanvas class="gpu-edges" aria-hidden="true"></canvas>
    }
    <div class="viewport" [style.transform]="transform()">
      <svg class="edges">
        @for (edge of svgEdges(); track edge.data.id) {
          <svg:g
            class="edge"
            role="group"
            tabindex="0"
            [attr.data-id]="edge.data.id"
            [attr.aria-label]="label(edge)"
            [class.selected]="edge.selected()"
            (click)="select(edge)"
          >
            @if (edge.custom && customEdge(); as template) {
              <ng-container *ngTemplateOutlet="template; context: { $implicit: edge.data, path: edge.d() }" />
            } @else {
              <svg:path class="line" [attr.d]="edge.d()" />
            }
            <svg:path class="interaction" [attr.d]="edge.d()" [attr.stroke-width]="edge.data.interactionWidth ?? 20" />
          </svg:g>
        }
        @for (edge of cursorEdges(); track edge.data.id) {
          <svg:g
            #cursorElement
            class="edge cursor-edge"
            role="group"
            tabindex="0"
            [attr.data-id]="edge.data.id"
            [attr.aria-label]="label(edge)"
            [class.selected]="edge.selected()"
            (click)="select(edge)"
            (keydown)="key($event)"
          >
            <svg:path class="line" [attr.d]="edge.d()" />
          </svg:g>
        }
      </svg>
      @if (!(proxying() && lod() === 'remove')) {
        <div class="nodes" [style.visibility]="proxying() ? 'hidden' : null">
          @for (node of graph().nodes; track node.id) {
            <div class="node" [style.transform]="'translate(' + node.position().x + 'px,' + node.position().y + 'px)'">
              {{ node.id }}
            </div>
          }
        </div>
      }
    </div>
    @if (proxying()) {
      <canvas #proxyCanvas class="proxies" aria-hidden="true"></canvas>
    }
    @if (gpuEdges().length) {
      <button #cursorButton type="button" class="cursor" (keydown)="key($event)" (click)="step(1)">
        {{ gpuEdges().length }} edges drawn on a canvas. Arrow keys move between them.
      </button>
    }
  `,
})
export class FlowView {
  readonly nodes = input.required<readonly FlowNode[]>();
  readonly edges = input.required<readonly FlowEdge[]>();
  readonly lod = input<'dom' | 'hidden' | 'remove'>('dom');
  readonly viewport = model({ x: 0, y: 0, zoom: 1 });
  readonly customEdge = contentChild<TemplateRef<{ $implicit: FlowEdge; path: string }>>('customEdge');

  private readonly layer = inject(EdgeLayer, { optional: true });
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly edgeCanvas = viewChild<ElementRef<HTMLCanvasElement>>('edgeCanvas');
  private readonly proxyCanvas = viewChild<ElementRef<HTMLCanvasElement>>('proxyCanvas');
  private readonly cursorElement = viewChild<ElementRef<SVGGElement>>('cursorElement');
  private readonly cursorButton = viewChild<ElementRef<HTMLButtonElement>>('cursorButton');

  /** False on the server and during hydration: both render every edge as SVG. */
  readonly takenOver = signal(false);
  readonly painted = signal(false);
  private readonly size = signal({ width: 0, height: 0 });
  private readonly revision = signal(0);
  private readonly cursor = signal(-1);
  private renderer: EdgeRenderer | null = null;
  private drawn: EdgeScene | null = null;

  readonly graph = computed(() => {
    const nodes = this.nodes().map((node) => ({ id: node.id, position: signal(node.position), edges: [] as number[] }));
    const byId = new Map(nodes.map((node) => [node.id, node]));
    const edges: EdgeRecord[] = [];
    for (const data of this.edges()) {
      const source = byId.get(data.source);
      const target = byId.get(data.target);
      if (!source || !target) continue;
      const curves = signal(untracked(() => route(data.type ?? 'bezier', source.position(), target.position())));
      source.edges.push(edges.length);
      target.edges.push(edges.length);
      edges.push({
        data,
        source,
        target,
        curves,
        d: computed(() => toPath(curves())),
        selected: signal(data.selected ?? false),
        custom: data.type === 'custom',
        gpu: -1,
      });
    }
    return { nodes, edges };
  });

  /** The buffers of the layer: every edge it says it can draw. */
  private readonly gpu = computed(() => {
    const layer = this.layer;
    if (!layer || !this.takenOver()) return null;
    const edges = this.graph().edges.filter((edge) => layer.draws(edge.data));
    edges.forEach((edge, i) => (edge.gpu = i));
    return untracked(() => {
      const scene = createScene(
        edges.map((edge) => ({
          segments: edge.curves(),
          flags: edge.selected() ? SELECTED : 0,
          interaction: edge.data.interactionWidth ?? 20,
        })),
      );
      return { edges, scene, hits: new GridHits(scene) };
    });
  });
  protected readonly gpuEdges = computed(() => this.gpu()?.edges ?? []);
  protected readonly svgEdges = computed(() => {
    const all = this.graph().edges;
    const layer = this.layer;
    return layer && this.gpu() ? all.filter((edge) => !layer.draws(edge.data)) : all;
  });
  protected readonly cursorEdges = computed(() => {
    const edge = this.gpuEdges()[this.cursor()];
    return edge ? [edge] : [];
  });
  protected readonly proxying = computed(
    () => this.lod() !== 'dom' && this.size().width > 0 && this.viewport().zoom < PROXY_ZOOM,
  );
  protected readonly transform = computed(() => {
    const { x, y, zoom } = this.viewport();
    return `translate(${String(x)}px,${String(y)}px) scale(${String(zoom)})`;
  });

  constructor() {
    const destroy = inject(DestroyRef);
    afterNextRender(() => {
      const measure = () => this.size.set({ width: this.host.clientWidth, height: this.host.clientHeight });
      const observer = new ResizeObserver(measure);
      observer.observe(this.host);
      measure();
      this.takenOver.set(this.layer !== null);
      destroy.onDestroy(() => {
        observer.disconnect();
        this.renderer?.destroy();
      });
    });
    afterRenderEffect(() => {
      const canvas = this.edgeCanvas()?.nativeElement;
      const gpu = this.gpu();
      if (!canvas || !gpu || !this.size().width) return;
      this.renderer ??= this.layer?.create(canvas) ?? null;
      if (!this.renderer) {
        this.takenOver.set(false); // no context: SVG stays
        return;
      }
      if (this.drawn !== gpu.scene) this.renderer.setScene((this.drawn = gpu.scene));
      this.revision();
      this.renderer.draw(this.view());
      this.painted.set(true);
    });
    afterRenderEffect(() => {
      const canvas = this.proxyCanvas()?.nativeElement;
      if (!canvas) return;
      this.revision();
      this.drawProxies(canvas, this.view());
    });
    // Focus follows the keyboard cursor onto its real SVG element.
    afterRenderEffect(() => this.cursorElement()?.nativeElement.focus());
  }

  private view(): LayerView {
    return { ...this.viewport(), ...this.size(), dpr: window.devicePixelRatio };
  }

  private drawProxies(canvas: HTMLCanvasElement, view: LayerView): void {
    const width = Math.round(view.width * view.dpr);
    const height = Math.round(view.height * view.dpr);
    if (canvas.width !== width || canvas.height !== height) Object.assign(canvas, { width, height });
    const context = canvas.getContext('2d');
    if (!context) return;
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.clearRect(0, 0, width, height);
    const k = view.zoom * view.dpr;
    context.setTransform(k, 0, 0, k, view.x * view.dpr, view.y * view.dpr);
    // One path for all boxes: a `drawImage` per node costs about 3 µs, 60 ms a frame at 20k.
    context.beginPath();
    for (const node of this.graph().nodes) {
      const { x, y } = untracked(node.position);
      context.rect(x, y, NODE_WIDTH, NODE_HEIGHT);
    }
    context.fillStyle = '#fff';
    context.fill();
    context.strokeStyle = '#1a192b';
    context.lineWidth = 2;
    context.stroke();
  }

  moveNode(index: number, position: FlowNode['position']): void {
    const node = this.graph().nodes[index];
    if (!node) return;
    node.position.set(position);
    const gpu = this.gpu();
    const moved: number[] = [];
    for (const i of node.edges) {
      const edge = this.graph().edges[i];
      if (!edge) continue;
      const curves = route(edge.data.type ?? 'bezier', edge.source.position(), edge.target.position());
      edge.curves.set(curves);
      if (!gpu || edge.gpu < 0) continue;
      gpu.hits.remove(edge.gpu);
      gpu.scene.curves.set(curves, (gpu.scene.first[edge.gpu] ?? 0) * 8);
      gpu.hits.add(edge.gpu);
      moved.push(edge.gpu);
    }
    this.renderer?.update(moved);
    this.revision.update((n) => n + 1);
  }

  private restyle(edge: EdgeRecord): void {
    const gpu = this.gpu();
    if (!gpu || edge.gpu < 0) return;
    // The cursor edge is drawn by the SVG layer, so the canvas drops it.
    gpu.scene.flags[edge.gpu] = (edge.selected() ? SELECTED : 0) | (this.cursor() === edge.gpu ? HIDDEN : 0);
    this.renderer?.update([edge.gpu]);
    this.revision.update((n) => n + 1);
  }

  protected select(edge: EdgeRecord): void {
    edge.selected.update((selected) => !selected);
    this.restyle(edge);
  }

  protected label(edge: EdgeRecord): string {
    return `Edge from ${edge.data.source} to ${edge.data.target}`;
  }

  protected step(by: number): void {
    const count = this.gpuEdges().length;
    const previous = this.gpuEdges()[this.cursor()];
    this.cursor.set((((this.cursor() + by) % count) + count) % count);
    const next = this.gpuEdges()[this.cursor()];
    if (previous) this.restyle(previous);
    if (!next) return;
    this.restyle(next);
    this.reveal(next);
  }

  /** Pans so that the edge under the cursor is on screen. */
  private reveal(edge: EdgeRecord): void {
    const [sx = 0, sy = 0] = edge.curves();
    const tx = edge.curves().at(-2) ?? 0;
    const ty = edge.curves().at(-1) ?? 0;
    const { x, y, zoom } = this.viewport();
    const { width, height } = this.size();
    const cx = ((sx + tx) / 2) * zoom + x;
    const cy = ((sy + ty) / 2) * zoom + y;
    if (cx >= 0 && cy >= 0 && cx <= width && cy <= height) return;
    this.viewport.set({ x: x + width / 2 - cx, y: y + height / 2 - cy, zoom });
  }

  protected key(event: KeyboardEvent): void {
    const move = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
    const current = this.gpuEdges()[this.cursor()];
    if (move) this.step(move);
    else if ((event.key === 'Enter' || event.key === ' ') && current && event.target !== this.cursorButton()?.nativeElement)
      this.select(current);
    else if (event.key === 'Escape' && current) {
      this.cursorButton()?.nativeElement.focus();
      this.cursor.set(-1);
      this.restyle(current);
    } else return;
    event.preventDefault();
  }

  /** Index hit test of the canvas edges; SVG edges get DOM events. */
  hit(clientX: number, clientY: number): number {
    const box = this.host.getBoundingClientRect();
    const { x, y, zoom } = this.viewport();
    return this.gpu()?.hits.hit((clientX - box.left - x) / zoom, (clientY - box.top - y) / zoom) ?? -1;
  }

  protected paneClick(event: MouseEvent): void {
    if (event.target !== this.host) return;
    const edge = this.gpuEdges()[this.hit(event.clientX, event.clientY)];
    if (edge) this.select(edge);
  }

  /** For the measurements: the layer, its buffers and the index. */
  internals() {
    return { renderer: this.renderer, gpu: this.gpu(), view: this.view(), edges: this.graph().edges };
  }
}
