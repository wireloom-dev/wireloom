import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  computed,
  inject,
  input,
  viewChild,
} from '@angular/core';
import { BUILT_IN_GESTURES, GestureSet, provideBuiltInGestures } from '../gestures/provide';
import { Arbiter } from '../input/arbiter';
import { BrowserClock } from '../input/clock';
import { Pipeline } from '../input/pipeline';
import { AfDragHandle, AfNoDrag, AfPart, Registry } from '../input/registry';
import type { PartRef, Point } from '../input/types';
import { FlowModel, NODE_HEIGHT, NODE_WIDTH, handlesOf, type FlowNode } from './model';

interface NodeParts {
  readonly node: PartRef;
  readonly handles: readonly { type: string; part: PartRef }[];
}

@Component({
  selector: 'af-flow',
  imports: [AfPart, AfDragHandle, AfNoDrag],
  providers: [Registry, Pipeline, provideBuiltInGestures()],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './flow.html',
  styleUrl: './flow.css',
  host: { class: 'angular-flow', tabindex: '-1' },
})
export class Flow {
  readonly model = input.required<FlowModel>();
  readonly fitView = input(false);
  private readonly viewportElement = viewChild.required<ElementRef<HTMLElement>>('viewport');
  private readonly pipeline = inject(Pipeline);
  private readonly builtIn = inject(BUILT_IN_GESTURES);
  private readonly gestures = inject(GestureSet, { optional: true });
  private arbiter?: Arbiter;

  protected readonly pane: PartRef = { kind: 'pane' };
  protected readonly selectionPart: PartRef = { kind: 'selection' };
  protected readonly width = NODE_WIDTH;
  protected readonly height = NODE_HEIGHT;

  protected readonly visible = computed(() => this.model().nodes().filter((n) => !n.hidden));
  protected readonly transform = computed(() => cssTransform(this.model().viewport()));
  protected readonly edges = computed(() => {
    const at = new Map(this.visible().flatMap(handlesOf).map((h) => [`${h.ref.nodeId}/${h.ref.type}`, h.at]));
    return this.model()
      .edges()
      .flatMap((e) => {
        const from = at.get(`${e.source}/source`);
        const to = at.get(`${e.target}/target`);
        return from && to ? [{ id: e.id, d: line(from, to) }] : [];
      });
  });
  protected readonly connectionPath = computed(() => {
    const c = this.model().connection();
    return c && line(c.fromPoint, c.to);
  });
  protected readonly lassoPath = computed(() =>
    this.model()
      .lasso()
      .map((p) => `${p.x},${p.y}`)
      .join(' '),
  );
  protected readonly selectionBox = computed(() => {
    const selected = this.visible().filter((n) => n.selected);
    if (!this.model().nodesSelectionActive() || !selected.length) return null;
    const x = Math.min(...selected.map((n) => n.position.x));
    const y = Math.min(...selected.map((n) => n.position.y));
    return {
      x,
      y,
      width: Math.max(...selected.map((n) => n.position.x)) + NODE_WIDTH - x,
      height: Math.max(...selected.map((n) => n.position.y)) + NODE_HEIGHT - y,
    };
  });
  protected readonly selecting = computed(() => this.model().selectionKeyPressed() || !!this.model().marquee());
  protected readonly panning = computed(() => this.arbiter?.state.panning() ?? false);

  private readonly parts = new WeakMap<FlowNode, NodeParts>();

  /** Stable per node object, or every change detection would register every node again. */
  protected partsOf(node: FlowNode): NodeParts {
    let parts = this.parts.get(node);
    if (!parts) {
      parts = {
        node: { kind: 'node', id: node.id },
        handles: handlesOf(node).map((h) => ({ type: h.ref.type, part: { kind: 'handle', ...h.ref } })),
      };
      this.parts.set(node, parts);
    }
    return parts;
  }

  constructor() {
    const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    const destroy = inject(DestroyRef);
    afterNextRender(() => {
      const model = this.model();
      model.size.set({ width: host.offsetWidth, height: host.offsetHeight });
      model.writeViewport = (v) => (this.viewportElement().nativeElement.style.transform = cssTransform(v));
      if (this.fitView()) fit(model);
      this.arbiter = new Arbiter(model, new BrowserClock(), [...this.builtIn, ...(this.gestures?.all() ?? [])]);
      destroy.onDestroy(this.pipeline.connect(model, this.arbiter).attach(host));
    });
  }
}

const cssTransform = (v: { x: number; y: number; zoom: number }) => `translate(${v.x}px, ${v.y}px) scale(${v.zoom})`;
const line = (a: Point, b: Point) => `M ${a.x},${a.y} C ${a.x},${(a.y + b.y) / 2} ${b.x},${(a.y + b.y) / 2} ${b.x},${b.y}`;

function fit(model: FlowModel): void {
  const nodes = model.nodes().filter((n) => !n.hidden);
  if (!nodes.length) return;
  const xs = nodes.map((n) => n.position.x);
  const ys = nodes.map((n) => n.position.y);
  const bounds = {
    width: Math.max(...xs) + NODE_WIDTH - Math.min(...xs),
    height: Math.max(...ys) + NODE_HEIGHT - Math.min(...ys),
  };
  const { width, height } = model.size();
  const centre = { x: Math.min(...xs) + bounds.width / 2, y: Math.min(...ys) + bounds.height / 2 };
  model.zoomTo(Math.min(width / bounds.width, height / bounds.height) / 1.1, centre, { x: width / 2, y: height / 2 });
}
