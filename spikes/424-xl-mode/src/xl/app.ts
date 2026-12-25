// The prototype: every node and edge drawn by the graphics card, a real flow on top for what is near, and the document in
// a worker (`?document=page` for the same without a worker).
import { ChangeDetectionStrategy, Component, computed, inject, signal, viewChild } from '@angular/core';
import { Wireloom } from '@wireloom/core';
import { NODE, around, createGraph, middle, viewportOf, type View } from '../shared/graph';
import { PlainNode } from '../shared/plain-node';
import { firstDraw, run, scenarios, warmUp, type Editor, type Scenario } from '../shared/scenarios';
import { provideXlCommands } from './commands';
import { pagePort, workerPort } from './document-port';
import { Lens } from './lens';
import { XlDriver } from './xl-driver';
import { XlStore } from './xl-store';

const query = new URLSearchParams(location.search);
const count = Number(query.get('nodes') ?? 100_000);
const view = (query.get('view') ?? 'near') as View;
/** As it comes from a server. */
const text = new TextEncoder().encode(JSON.stringify(createGraph(count, true)));

@Component({
  selector: 'app-root',
  imports: [Wireloom, XlDriver],
  providers: [
    { provide: XlStore, useFactory: () => new XlStore(query.get('document') === 'page' ? pagePort() : workerPort()) },
    { provide: Lens, useFactory: () => new Lens(inject(XlStore), query.get('sliced') !== 'false') },
    provideXlCommands(),
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="beat"></div>
    <div class="pane">
      <canvas #canvas class="picture" aria-hidden="true"></canvas>
      @if (isMounted()) {
        <wire-loom
          [(nodes)]="lens.nodes"
          [edges]="noEdges"
          [nodeTypes]="nodeTypes"
          [defaultViewport]="viewport"
          minZoom="0.001"
          [autoPanOnNodeDrag]="false"
          [deleteKeyCode]="null"
        >
          <app-xl-driver [canvas]="canvas" />
        </wire-loom>
      }
      <p class="status" role="status">{{ status() }}</p>
    </div>
  `,
})
export class XlApp {
  protected readonly nodeTypes = { plain: PlainNode };
  protected readonly noEdges = [];
  protected readonly viewport = viewportOf(count, view);
  protected readonly isMounted = signal(false);
  protected readonly lens = inject(Lens);
  private readonly store = inject(XlStore);
  private readonly driver = viewChild(XlDriver);
  protected readonly status = computed(() => {
    const { nodes, edges } = this.store.selected();
    return `${String(this.store.count())} nodes, ${String(nodes)} nodes and ${String(edges)} edges selected`;
  });

  constructor() {
    const { store } = this;
    const drawn = () => this.driver()?.renderer?.drawn;
    const centre = middle(count);
    let added = -1;
    const editor: Editor = {
      home: () => {
        void this.driver()?.instance.viewport.setViewport(viewportOf(count, view));
      },
      select: (nodes) => {
        if (nodes === 'all') void store.send({ do: 'select', nodes });
        else void store.select(nodes === 'none' ? [] : nodes);
      },
      add: () => {
        const viewport = this.driver()?.instance.viewport.viewport() ?? { x: 0, y: 0, zoom: 1 };
        const { x, y, zoom } = viewport;
        added = store.columns.nodeCount;
        const box = { x: (300 - x) / zoom, y: (300 - y) / zoom, ...NODE };
        void store.send({ do: 'add', box, label: 'New', from: centre });
      },
      remove: () => {
        void store.send({ do: 'delete', node: added });
      },
      undo: () => {
        void store.send({ do: 'undo' });
      },
      redo: () => {
        void store.send({ do: 'redo' });
      },
      state: (kind) => {
        const last = drawn();
        if (!last) return undefined;
        if (kind === 'viewport') return `${String(last.view.x)} ${String(last.view.y)} ${String(last.view.zoom)}`;
        return kind === 'drag' ? `${String(last.drag.x)} ${String(last.drag.y)}` : last.version;
      },
      middle: () => {
        const { x, y, zoom } = this.driver()?.instance.viewport.viewport() ?? { x: 0, y: 0, zoom: 1 };
        const place = store.place(centre);
        return { x: (place.x + place.width / 2) * zoom + x, y: (place.y + place.height / 2) * zoom + y };
      },
      gpuTimes: () => this.driver()?.renderer?.gpuTimes.splice(0) ?? [],
    };
    const all = scenarios(editor, around(count, Number(query.get('many') ?? 1000)));
    let current: Scenario | undefined;
    window.measure = {
      first: () =>
        firstDraw(
          () => {
            this.isMounted.set(true);
            void store.send({ do: 'load', text });
          },
          () => drawn()?.nodes === count,
          () => document.getElementsByClassName('angular-flow__node').length,
        ),
      warmUp: async (name) => {
        current = all[name]?.();
        if (!current) throw new Error(`There is no scenario "${name}".`);
        await warmUp(current, editor);
      },
      run: async (steps, limit) => {
        if (!current) throw new Error('Nothing has begun.');
        return run(current, steps, limit, editor);
      },
      end: () => {
        current?.end?.();
        current = undefined;
      },
    };
    // For `check.mjs`.
    Object.assign(window, { xl: { store, lens: this.lens, count, middle: centre, editor } });
  }
}
