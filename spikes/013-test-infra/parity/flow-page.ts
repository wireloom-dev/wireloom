// A hand-written stand-in for a flow, only as deep as `pane.spec.ts` looks. It is not library
// code: it exists to find out what the upstream suite assumes about a page.
import { afterNextRender, Component, computed, ElementRef, inject, input, signal, viewChild } from '@angular/core';
import { CONFIGS, type FlowConfig } from './configs';

interface Point {
  x: number;
  y: number;
}
interface FlowNode extends Point {
  id: string;
  source: boolean;
  target: boolean;
}
interface Viewport extends Point {
  zoom: number;
}
type Gesture =
  | { kind: 'pan'; from: Point; start: Viewport }
  | { kind: 'select'; from: Point }
  | { kind: 'node'; id: string; grab: Point; last: Point }
  | { kind: 'connect'; last: Point };

const WIDTH = 150;
const HEIGHT = 40;
const MIN_ZOOM = 0.25;
const MAX_ZOOM = 4;
const EDGE = 40;
const SPEED = 15;
// Unequal on purpose. `autoPanOnNodeDrag` pans one way, then the other, and only asserts that the
// viewport differs: with equal speeds the two phases cancel exactly when they last as many frames.
const SPEED_BACK = 20;

@Component({
  selector: 'app-flow-page',
  template: `
    <div class="angular-flow">
      <div class="angular-flow__renderer">
        <div
          #pane
          class="angular-flow__pane"
          [class.selection]="shift()"
          (pointerdown)="paneDown($event)"
          (pointermove)="move($event)"
          (pointerup)="up()"
          (pointercancel)="up()"
          (wheel)="wheel($event)"
          (contextmenu)="$event.preventDefault()"
        >
          <div #view class="angular-flow__viewport" [style.transform]="bound()">
            <svg class="angular-flow__edges">
              @for (edge of edges(); track edge.id) {
                <g class="angular-flow__edge" [attr.data-id]="edge.id">
                  <path class="angular-flow__edge-path" [attr.d]="edge.d" />
                </g>
              }
            </svg>
            @for (node of nodes(); track node.id) {
              <div
                class="angular-flow__node"
                [attr.data-id]="node.id"
                [style.transform]="'translate(' + node.x + 'px,' + node.y + 'px)'"
                (pointerdown)="nodeDown($event, node)"
              >
                {{ node.id }}
                @if (node.target) {
                  <div class="angular-flow__handle target" [attr.data-nodeid]="node.id"></div>
                }
                @if (node.source) {
                  <div
                    class="angular-flow__handle source"
                    [attr.data-nodeid]="node.id"
                    (pointerdown)="connectDown($event)"
                  ></div>
                }
              </div>
            }
          </div>
          @if (selection(); as box) {
            <div
              class="angular-flow__selection"
              [style.left.px]="box.x"
              [style.top.px]="box.y"
              [style.width.px]="box.width"
              [style.height.px]="box.height"
            ></div>
          }
        </div>
      </div>
    </div>
  `,
  styles: `
    :host,
    .angular-flow,
    .angular-flow__renderer,
    .angular-flow__pane {
      display: block;
      height: 100%;
      overflow: hidden;
    }
    .angular-flow__pane {
      position: relative;
      touch-action: none;
      user-select: none;
    }
    .angular-flow__viewport {
      position: absolute;
      inset: 0;
      transform-origin: 0 0;
    }
    svg {
      position: absolute;
      overflow: visible;
    }
    path {
      fill: none;
      stroke: #999;
    }
    .angular-flow__node {
      position: absolute;
      width: 150px;
      height: 40px;
      border: 1px solid #999;
      box-sizing: border-box;
    }
    .angular-flow__handle {
      position: absolute;
      left: 72px;
      width: 6px;
      height: 6px;
      background: #333;
    }
    .source {
      bottom: -3px;
    }
    .target {
      top: -3px;
    }
    .angular-flow__selection {
      position: absolute;
      background: rgb(0 0 255 / 0.1);
    }
  `,
  host: { '(window:keydown)': 'shift.set($event.shiftKey)', '(window:keyup)': 'shift.set($event.shiftKey)' },
})
export class FlowPage {
  readonly config = input.required<string>();

  private readonly pane = viewChild.required<ElementRef<HTMLElement>>('pane');
  private readonly view = viewChild.required<ElementRef<HTMLElement>>('view');
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  protected readonly shift = signal(false);
  protected readonly selection = signal<{ x: number; y: number; width: number; height: number } | null>(null);
  protected readonly nodes = signal<readonly FlowNode[]>([
    { id: '1', x: 0, y: 0, source: true, target: false },
    { id: '2', x: -100, y: 100, source: true, target: true },
    { id: '3', x: 100, y: 100, source: true, target: true },
  ]);
  protected readonly edges = computed(() => {
    const [one, ...others] = this.nodes();
    if (!one) return [];
    return others.map((other, index) => ({
      id: index === 0 ? 'first-edge' : 'second-edge',
      d: `M${one.x + WIDTH / 2},${one.y + HEIGHT}L${other.x + WIDTH / 2},${other.y}`,
    }));
  });

  /**
   * How the viewport transform reaches the DOM. `direct` writes the style inside the event
   * handler; `binding` leaves it to change detection. The Playwright config picks one.
   */
  private readonly binding = signal(false);
  private readonly viewport = signal<Viewport | null>(null);
  protected readonly bound = computed(() => {
    const viewport = this.viewport();
    return this.binding() && viewport ? toTransform(viewport) : null;
  });

  private gesture: Gesture | null = null;
  private frame = 0;

  constructor() {
    afterNextRender(() => {
      this.binding.set(localStorage.getItem('viewport-write') === 'binding');
      this.write(this.options.viewport ?? (this.options.fitView ? this.fit() : { x: 0, y: 0, zoom: 1 }));
      this.host.nativeElement.dataset['ready'] = '';
    });
  }

  private get options(): FlowConfig {
    return CONFIGS[this.config()] ?? (CONFIGS['general'] as FlowConfig);
  }

  private write(next: Viewport): void {
    this.viewport.set(next);
    if (!this.binding()) this.view().nativeElement.style.transform = toTransform(next);
  }

  private fit(): Viewport {
    const { clientWidth, clientHeight } = this.pane().nativeElement;
    const xs = this.nodes().map((node) => node.x);
    const ys = this.nodes().map((node) => node.y);
    const left = Math.min(...xs);
    const top = Math.min(...ys);
    const width = Math.max(...xs) + WIDTH - left;
    const height = Math.max(...ys) + HEIGHT - top;
    const zoom = clamp(Math.min(clientWidth / (width * 1.1), clientHeight / (height * 1.1)));
    return {
      x: (clientWidth - width * zoom) / 2 - left * zoom,
      y: (clientHeight - height * zoom) / 2 - top * zoom,
      zoom,
    };
  }

  private current(): Viewport {
    return this.viewport() ?? { x: 0, y: 0, zoom: 1 };
  }

  private local(event: { clientX: number; clientY: number }): Point {
    const box = this.pane().nativeElement.getBoundingClientRect();
    return { x: event.clientX - box.left, y: event.clientY - box.top };
  }

  private begin(event: PointerEvent, gesture: Gesture): void {
    event.stopPropagation();
    this.pane().nativeElement.setPointerCapture(event.pointerId);
    this.gesture = gesture;
  }

  protected paneDown(event: PointerEvent): void {
    const { panOnDrag, selectionOnDrag, controlPans } = this.options;
    const from = this.local(event);
    const touch = event.pointerType === 'touch';
    // The held key, not `event.shiftKey`: a touch sent over the DevTools protocol carries no modifiers.
    const selecting = this.shift();
    const pans =
      !selecting &&
      (touch ||
        (controlPans && event.ctrlKey && event.button === 0) ||
        (panOnDrag === true ? event.button === 0 : panOnDrag.includes(event.button)));
    if (pans) this.begin(event, { kind: 'pan', from, start: this.current() });
    else if (event.button === 0 && (selecting || selectionOnDrag)) this.begin(event, { kind: 'select', from });
  }

  protected nodeDown(event: PointerEvent, node: FlowNode): void {
    if (event.button !== 0) return;
    const { x, y, zoom } = this.current();
    const at = this.local(event);
    const grab = { x: (at.x - x) / zoom - node.x, y: (at.y - y) / zoom - node.y };
    this.begin(event, { kind: 'node', id: node.id, grab, last: at });
    this.autoPan();
  }

  protected connectDown(event: PointerEvent): void {
    this.begin(event, { kind: 'connect', last: this.local(event) });
    this.autoPan();
  }

  protected move(event: PointerEvent): void {
    const gesture = this.gesture;
    if (!gesture) return;
    const at = this.local(event);
    if (gesture.kind === 'pan') {
      const { from, start } = gesture;
      this.write({ ...start, x: start.x + at.x - from.x, y: start.y + at.y - from.y });
    } else if (gesture.kind === 'select') {
      const { from } = gesture;
      this.selection.set({
        x: Math.min(from.x, at.x),
        y: Math.min(from.y, at.y),
        width: Math.abs(at.x - from.x),
        height: Math.abs(at.y - from.y),
      });
    } else {
      gesture.last = at;
      this.drag();
    }
  }

  protected up(): void {
    this.gesture = null;
    this.selection.set(null);
    cancelAnimationFrame(this.frame);
  }

  private drag(): void {
    const gesture = this.gesture;
    if (gesture?.kind !== 'node') return;
    const { x, y, zoom } = this.current();
    const next = { x: (gesture.last.x - x) / zoom - gesture.grab.x, y: (gesture.last.y - y) / zoom - gesture.grab.y };
    this.nodes.update((nodes) => nodes.map((node) => (node.id === gesture.id ? { ...node, ...next } : node)));
  }

  private autoPan(): void {
    if (!this.options.autoPan) return;
    const step = (): void => {
      const gesture = this.gesture;
      if (gesture?.kind !== 'node' && gesture?.kind !== 'connect') return;
      const { clientWidth, clientHeight } = this.pane().nativeElement;
      const push = (at: number, size: number) => (at < EDGE ? SPEED : at > size - EDGE ? -SPEED_BACK : 0);
      const by = { x: push(gesture.last.x, clientWidth), y: push(gesture.last.y, clientHeight) };
      if (by.x || by.y) {
        const viewport = this.current();
        this.write({ ...viewport, x: viewport.x + by.x, y: viewport.y + by.y });
        this.drag();
      }
      this.frame = requestAnimationFrame(step);
    };
    this.frame = requestAnimationFrame(step);
  }

  protected wheel(event: WheelEvent): void {
    event.preventDefault();
    const viewport = this.current();
    if (this.options.panOnScroll) {
      this.write({ ...viewport, x: viewport.x - event.deltaX / 2, y: viewport.y - event.deltaY / 2 });
    } else if (this.options.zoomOnScroll) {
      const zoom = clamp(viewport.zoom * 2 ** (-event.deltaY * 0.002));
      const at = this.local(event);
      const ratio = zoom / viewport.zoom;
      this.write({ x: at.x - (at.x - viewport.x) * ratio, y: at.y - (at.y - viewport.y) * ratio, zoom });
    }
  }
}

function clamp(zoom: number): number {
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom));
}

/** The format `getTransform` of the suite parses, and the one React Flow writes. */
function toTransform({ x, y, zoom }: Viewport): string {
  return `translate(${x}px,${y}px) scale(${zoom})`;
}
