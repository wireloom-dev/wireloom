import {
  Component,
  DestroyRef,
  afterNextRender,
  afterRenderEffect,
  effect,
  inject,
  input,
  untracked,
} from '@angular/core';
import { rectToRendererRect, type SelectionRect } from '@wireloom/kernel';
import { injectFlowEvent, injectFlowRuntime } from '@wireloom/primitives';
import { Lens } from './lens';
import { XlRenderer } from './renderer';
import { XlStore } from './xl-store';

/** Lives in the flow and connects it with the picture, the document and the lens. */
@Component({ selector: 'app-xl-driver', template: '' })
export class XlDriver {
  readonly canvas = input.required<HTMLCanvasElement>();
  renderer: XlRenderer | undefined;
  private readonly store = inject(XlStore);
  private readonly lens = inject(Lens);
  private readonly runtime = injectFlowRuntime();
  private readonly isAdding = this.runtime.keymap.isActive('multi-selection');
  readonly instance = this.runtime;

  constructor() {
    const { store, lens, runtime } = this;
    const { viewport, selection } = runtime;
    afterNextRender(() => {
      this.renderer = new XlRenderer(this.canvas(), store);
    });
    inject(DestroyRef).onDestroy(() => this.renderer?.destroy());

    // In the frame in which the flow writes the same viewport to its elements.
    afterRenderEffect(() => {
      store.version();
      store.drag();
      const size = viewport.size();
      this.renderer?.draw(viewport.viewport(), size, window.devicePixelRatio);
    });
    effect(() => {
      store.version();
      const { x, y, zoom } = viewport.viewport();
      const view = rectToRendererRect({ x: 0, y: 0, ...viewport.size() }, [x, y, zoom]);
      untracked(() => {
        lens.update(view, zoom);
      });
    });

    // Of the real nodes. The flow moves the selected ones it has, and the picture moves all of them.
    injectFlowEvent('nodeDrag', ({ node }) => {
      const index = lens.indexOf(node.id);
      if (index === undefined) return;
      const { places } = store.columns;
      store.drag.set({
        x: node.position.x - (places[index * 4] ?? 0),
        y: node.position.y - (places[index * 4 + 1] ?? 0),
      });
    });
    injectFlowEvent('nodeDragStop', () => {
      void store.drop();
    });
    injectFlowEvent('selectionChange', ({ nodes }) => {
      this.takeSelection(nodes.flatMap(({ id }) => lens.indexOf(id) ?? []));
    });
    injectFlowEvent('connect', ({ source, target }) => {
      this.connect(lens.indexOf(source), lens.indexOf(target));
    });
    // The end of a connection over a node that is still a picture.
    injectFlowEvent('connectEnd', ({ event, connectionState: { isValid, fromNode } }) => {
      if (isValid || !event || !fromNode) return;
      const point = viewport.screenToFlowPosition({ x: event.clientX, y: event.clientY }, { snapToGrid: false });
      this.connect(lens.indexOf(fromNode.id), store.nodeAt(point));
    });
    injectFlowEvent('paneClick', (event) => {
      const point = viewport.screenToFlowPosition({ x: event.clientX, y: event.clientY }, { snapToGrid: false });
      // A click on the picture of a node arrives here too, after the gesture has had it.
      if (store.nodeAt(point) !== undefined) return;
      const edge = store.edgeAt(point, 8 / untracked(viewport.viewport).zoom);
      const add = untracked(this.isAdding);
      void store.send({
        do: 'select',
        nodes: new Uint32Array(),
        ...(edge === undefined ? {} : { edges: Uint32Array.of(edge) }),
        add,
      });
    });

    // The rectangle is gone when its end is told.
    let marquee: SelectionRect | undefined;
    effect(() => {
      marquee = selection.rect() ?? marquee;
    });
    injectFlowEvent('selectionEnd', () => {
      if (!marquee) return;
      const { x, y, zoom } = untracked(viewport.viewport);
      const { x: left, y: top, width, height } = marquee;
      void store.send({ do: 'select-in', box: rectToRendererRect({ x: left, y: top, width, height }, [x, y, zoom]) });
    });
  }

  private connect(source: number | undefined, target: number | undefined): void {
    if (source === undefined || target === undefined || source === target) return;
    void this.store.send({ do: 'connect', source, target });
  }

  /** The selection of the real nodes. It is an answer to the document when it says what is known already. */
  private takeSelection(nodes: readonly number[]): void {
    const { store, lens } = this;
    const now = new Set(nodes);
    const real = untracked(lens.nodes).flatMap(({ id }) => lens.indexOf(id) ?? []);
    if (real.every((index) => store.isSelected(index) === now.has(index))) return;
    void store.select(nodes, untracked(this.isAdding));
  }
}
