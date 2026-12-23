/**
 * The prototype page: the fixtures of upstream `pane.spec.ts` (general, non-defaults) on the prototype.
 * Node drag, connection drag and marquee are stand-ins, only as far as those tests need them.
 *
 * `?write=binding` renders the transform through an Angular binding instead of writing it in the handler.
 * `?measure` shows the wheel and gesture events of the device under test.
 */
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  afterNextRender,
  computed,
  signal,
  viewChild,
  viewChildren,
} from '@angular/core';
import { browserClock } from '../engine/clock';
import { attach, type Parts } from '../engine/dom';
import { createPanZoom, defaultOptions, type PanZoom, type PanZoomOptions } from '../engine/panzoom';
import type { Viewport } from '../math/viewport';

const nodes = [
  { id: '1', x: 0, y: 0 },
  { id: '2', x: -100, y: 100 },
  { id: '3', x: 100, y: 100 },
];
const NODE = { width: 150, height: 40 };
const EDGE_ZONE = 40;
const AUTO_PAN_SPEED = 15;

interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

@Component({
  selector: 'wl-app',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(window:keydown)': 'key($event, true)',
    '(window:keyup)': 'key($event, false)',
  },
  template: `
    <div #flow class="flow">
      <div #pane class="angular-flow__pane" [class.selection]="shift()" (pointerdown)="select($event)">
        <div #view class="angular-flow__viewport" [style.transform]="bound()">
          <svg class="edges">
            @for (edge of edges(); track edge.id) {
              <path [attr.data-id]="edge.id" [attr.d]="edge.d" />
            }
          </svg>
          @for (node of positions(); track node.id) {
            <div
              #node
              class="node"
              [attr.data-id]="node.id"
              [style.transform]="'translate(' + node.x + 'px, ' + node.y + 'px)'"
              (mousedown)="dragNode($event, node.id)"
            >
              {{ node.id }}
              <div class="angular-flow__handle" (mousedown)="connect($event)"></div>
            </div>
          }
        </div>
        @if (rect(); as box) {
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
    @if (measure) {
      <pre class="log">{{ log().join('\\n') }}</pre>
    }
  `,
  styles: `
    .flow,
    .angular-flow__pane {
      position: absolute;
      inset: 0;
      overflow: hidden;
      touch-action: none;
      user-select: none;
    }
    .angular-flow__viewport {
      position: absolute;
      transform-origin: 0 0;
    }
    .edges {
      position: absolute;
      overflow: visible;
    }
    path {
      fill: none;
      stroke: #888;
    }
    .node {
      position: absolute;
      box-sizing: border-box;
      width: 150px;
      height: 40px;
      border: 1px solid #333;
      background: #fff;
      text-align: center;
    }
    .angular-flow__handle {
      position: absolute;
      left: 71px;
      bottom: -4px;
      width: 8px;
      height: 8px;
      background: #333;
    }
    .angular-flow__selection {
      position: absolute;
      border: 1px dashed #06c;
    }
    .log {
      position: absolute;
      left: 0;
      bottom: 0;
      margin: 0;
      pointer-events: none;
      font-size: 11px;
    }
  `,
})
export class App {
  private readonly flow = viewChild.required<ElementRef<HTMLElement>>('flow');
  private readonly view = viewChild.required<ElementRef<HTMLElement>>('view');
  private readonly nodeElements = viewChildren<ElementRef<HTMLElement>>('node');

  private readonly query = new URLSearchParams(location.search);
  private readonly binding = this.query.get('write') === 'binding';
  private readonly nonDefault = location.pathname.endsWith('non-defaults');
  readonly measure = this.query.has('measure');

  readonly viewport = signal<Viewport>({ x: 0, y: 0, zoom: 1 });
  readonly positions = signal(nodes);
  readonly shift = signal(false);
  readonly rect = signal<Rect | null>(null);
  readonly log = signal<string[]>([]);
  readonly bound = computed(() => (this.binding ? transform(this.viewport()) : null));
  readonly edges = computed(() => {
    const [source, ...targets] = this.positions();
    return targets.map((target, i) => ({
      id: i === 0 ? 'first-edge' : 'second-edge',
      d: `M${(source?.x ?? 0) + 75},${(source?.y ?? 0) + NODE.height}L${target.x + 75},${target.y}`,
    }));
  });

  private readonly spaceKey = signal(false);
  private readonly zoomKey = signal(false);
  private readonly mac = navigator.userAgent.includes('Mac');
  private connecting = false;
  private panZoom: PanZoom | null = null;
  private size: [number, number] = [0, 0];

  constructor() {
    afterNextRender(() => this.start());
  }

  private options(): PanZoomOptions {
    const space = this.spaceKey();
    const panOnDrag = space || (this.nonDefault ? [1, 2] : true);
    return {
      ...defaultOptions,
      minZoom: this.nonDefault ? 0.5 : 0.25,
      maxZoom: this.nonDefault ? 2 : 4,
      panOnDrag: this.shift() ? false : panOnDrag,
      panOnScroll: space || this.nonDefault,
      panActivationKeyPressed: space,
      zoomActivationKeyPressed: this.zoomKey(),
      mac: this.mac,
    };
  }

  private start(): void {
    const flow = this.flow().nativeElement;
    const box = flow.getBoundingClientRect();
    this.size = [box.width, box.height];
    new ResizeObserver(([entry]) => {
      if (entry) this.size = [entry.contentRect.width, entry.contentRect.height];
    }).observe(flow);

    const panZoom = createPanZoom({
      viewport: this.viewport,
      size: () => this.size,
      options: () => this.options(),
      state: () => ({ userSelectionActive: this.rect() !== null, connectionInProgress: this.connecting }),
      clock: browserClock,
      project: this.binding
        ? undefined
        : (viewport) => (this.view().nativeElement.style.transform = transform(viewport)),
      gestureStart: (kind) => this.record(`${kind} start`),
      gestureEnd: (kind) => this.record(`${kind} end`),
    });
    this.panZoom = panZoom;
    const parts: Parts = new WeakMap();
    for (const node of this.nodeElements()) parts.set(node.nativeElement, { noPan: true, nodeLike: true });
    attach(flow, panZoom, parts);
    panZoom.init(this.nonDefault ? { x: 1.23, y: 9.87, zoom: 1.234 } : this.fit());
    if (this.measure) this.recordDevice(flow);
    Object.assign(window, { spike: { panZoom, viewport: this.viewport } });
  }

  private fit(): Viewport {
    const [width, height] = this.size;
    const bounds = { x: -100, y: 0, width: 350, height: 140 };
    const zoom = Math.max(0.25, Math.min(4, width / (bounds.width * 1.1), height / (bounds.height * 1.1)));
    return {
      x: width / 2 - (bounds.x + bounds.width / 2) * zoom,
      y: height / 2 - (bounds.y + bounds.height / 2) * zoom,
      zoom,
    };
  }

  key(event: KeyboardEvent, down: boolean): void {
    if (event.key === 'Shift') this.shift.set(down);
    if (event.code === 'Space') this.spaceKey.set(down);
    if (event.key === (this.mac ? 'Meta' : 'Control')) this.zoomKey.set(down);
  }

  select(event: PointerEvent): void {
    const options = this.options();
    const leftPans = options.panOnDrag === true;
    const selectionOnDrag = this.nonDefault && !leftPans && event.pointerType === 'mouse';
    if (event.button !== 0 || !(this.shift() || selectionOnDrag)) return;
    if (event.target !== event.currentTarget) return;
    const from = { x: event.clientX, y: event.clientY };
    track('pointer', (move) =>
      this.rect.set({
        x: Math.min(from.x, move.clientX),
        y: Math.min(from.y, move.clientY),
        width: Math.abs(move.clientX - from.x),
        height: Math.abs(move.clientY - from.y),
      }),
    ).then(() => this.rect.set(null));
  }

  dragNode(event: MouseEvent, id: string): void {
    if (event.button !== 0) return;
    let last = { x: event.clientX, y: event.clientY };
    const moveBy = (dx: number, dy: number) => {
      const { zoom } = this.viewport();
      this.positions.update((all) =>
        all.map((n) => (n.id === id ? { ...n, x: n.x + dx / zoom, y: n.y + dy / zoom } : n)),
      );
    };
    this.autoPan(
      !this.nonDefault,
      (move) => {
        moveBy(move.clientX - last.x, move.clientY - last.y);
        last = { x: move.clientX, y: move.clientY };
      },
      (dx, dy) => moveBy(-dx, -dy),
    );
  }

  connect(event: MouseEvent): void {
    event.stopPropagation();
    this.connecting = true;
    this.autoPan(!this.nonDefault).then(() => (this.connecting = false));
  }

  /** Follows the mouse until it is released, panning while it is near or past an edge of the pane. */
  private autoPan(
    enabled: boolean,
    moved: (event: MouseEvent) => void = () => undefined,
    panned: (dx: number, dy: number) => void = () => undefined,
  ): Promise<void> {
    let mouse: MouseEvent | null = null;
    let frame = 0;
    const velocity = (at: number, length: number) =>
      at < EDGE_ZONE ? AUTO_PAN_SPEED : at > length - EDGE_ZONE ? -AUTO_PAN_SPEED : 0;
    const loop = () => {
      if (mouse && enabled) {
        const dx = velocity(mouse.clientX, this.size[0]);
        const dy = velocity(mouse.clientY, this.size[1]);
        if (dx || dy) {
          this.panZoom?.panBy(dx, dy);
          panned(dx, dy);
        }
      }
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);
    return track('mouse', (event) => {
      mouse = event;
      moved(event);
    }).then(() => cancelAnimationFrame(frame));
  }

  private record(line: string): void {
    if (this.measure) this.log.update((lines) => [...lines.slice(-29), `${performance.now().toFixed(0)} ${line}`]);
  }

  private recordDevice(flow: HTMLElement): void {
    flow.addEventListener('wheel', (e) =>
      this.record(
        `wheel mode=${e.deltaMode} dx=${e.deltaX} dy=${e.deltaY} ctrl=${e.ctrlKey} shift=${e.shiftKey} meta=${e.metaKey}`,
      ),
    );
    for (const type of ['touchstart', 'touchend', 'gesturestart', 'gestureend']) {
      flow.addEventListener(type, () => this.record(type));
    }
  }
}

function transform({ x, y, zoom }: Viewport): string {
  return `translate(${x}px, ${y}px) scale(${zoom})`;
}

/** Calls `move` until the button or finger is released. */
function track<K extends 'mouse' | 'pointer'>(
  kind: K,
  move: (event: K extends 'mouse' ? MouseEvent : PointerEvent) => void,
): Promise<void> {
  return new Promise((done) => {
    const abort = new AbortController();
    const options = { signal: abort.signal };
    const end = () => {
      abort.abort();
      done();
    };
    window.addEventListener(`${kind}move`, move as (event: Event) => void, options);
    window.addEventListener(`${kind}up`, end, options);
    if (kind === 'pointer') window.addEventListener('pointercancel', end, options);
  });
}
