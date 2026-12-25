import { Injector, afterNextRender, computed, effect, inject, signal, untracked } from '@angular/core';
import { isSelectable, rectToRendererRect, selectOnClick, type Edge } from '@wireloom/kernel';
import {
  injectFlowRuntime,
  type FlowTarget,
  type FocusSample,
  type PointerSample,
  type Unregister,
} from '@wireloom/primitives';
import { defaultMessages, type CanvasEdgeLayerMessages } from './canvas-edge-layer-options';
import type { CanvasFlow } from './canvas-flow';

/** Where the keyboard goes from where it is. */
export type CursorStep = 'next' | 'previous' | 'first' | 'last';

/** The tab stop in front of the edges on the canvas, as a part of the flow. */
export const tabStop = { kind: 'custom', name: 'canvas-edges' } as const;

export const isTabStop = ({ part }: FlowTarget): boolean => part.kind === 'custom' && part.name === tabStop.name;

/**
 * The edges on the canvas that have an element now: the one under the pointer and the one the keyboard is on. Their
 * elements are parts of the flow like any other edge, so everything that happens to them comes from the pipeline.
 */
export class EdgeCursor {
  private readonly injector = inject(Injector);
  private readonly runtime = injectFlowRuntime();
  private readonly edgesFocusable = this.runtime.options.get('edgesFocusable');
  private readonly isSilent = this.runtime.options.get('disableKeyboardA11y');

  readonly messages: CanvasEdgeLayerMessages;

  /** The edge under the pointer. Only its element takes the pointer, or the one with the focus would hide others. */
  readonly pointed = signal<string | undefined>(undefined);
  /** Where the keyboard is, or was when it left the edges. */
  private readonly at = signal<string | undefined>(undefined);
  /** The edge whose focus is to be seen, because the keyboard brought it there. */
  readonly focusVisible = signal<string | undefined>(undefined);
  /** Whether the keyboard is at the tab stop. */
  readonly isAtStop = signal(false);

  /** The edges that need an element. The one with the focus stays the first, because an element that moves loses it. */
  readonly shown = computed((): readonly string[] => {
    const wanted = [this.at(), this.pointed(), this.flow.reconnecting()];
    return [...new Set(wanted)].filter((id): id is string => id !== undefined && this.flow.drawn().has(id));
  });
  /** How many edges the keyboard can reach. */
  readonly count = computed(() =>
    this.isSilent() ? 0 : [...this.flow.drawn().keys()].filter((id) => this.isReachable(id)).length,
  );

  /** The element of the tab stop. */
  stop: HTMLElement | undefined;
  /** The element of the edge the keyboard is on, on the canvas or in SVG. */
  private element: Element | undefined;

  /** @param flow - the flow and its canvas */
  constructor(readonly flow: CanvasFlow) {
    this.messages = { ...defaultMessages, ...flow.options.messages };
    // A selected edge goes to SVG and a deleted one goes for good. Before their elements go, the focus moves on.
    effect(
      () => {
        const id = this.at();
        if (id === undefined) return;
        const isThere = this.runtime.edges.edge(id) !== undefined;
        if (!flow.drawn().has(id) || !isThere) {
          untracked(() => {
            this.leave(id);
          });
        }
      },
      { injector: this.injector },
    );
  }

  /** Starts to follow the pointer, the focus and the keys. */
  listen(): Unregister {
    const { input, viewport } = this.runtime;
    const stops = [
      input.onTarget('pane', 'move', ({ target, event }) => {
        const own =
          target.part.kind === 'pane' || (target.owner !== null && target.owner.id === untracked(this.pointed));
        const point = viewport.screenToFlowPosition({ x: event.clientX, y: event.clientY }, { snapToGrid: false });
        this.pointed.set(own ? this.flow.edgeAt(point) : undefined);
      }),
      input.onTarget('pane', 'leave', () => {
        this.pointed.set(undefined);
      }),
      input.onFocus((sample) => {
        this.follow(sample);
      }),
      input.onKey((sample) => {
        const id = sample?.down && sample.key === 'Escape' && sample.target?.owner?.id;
        // The key deselects the edge as well, if it is selected.
        if (id && id === untracked(this.at)) this.focusStop();
      }),
    ];
    return () => {
      for (const stop of stops) stop();
    };
  }

  /**
   * Moves the keyboard to another edge of the canvas and shows it.
   *
   * @param step - where to
   * @param from - the edge with the focus; `undefined` from the tab stop
   * @returns whether there is one
   */
  move(step: CursorStep, from: string | undefined): boolean {
    return untracked(() => {
      // The edge with the focus may be one in SVG. Its place is still where to go on.
      const ids = this.runtime.edges.ids().filter((id) => id === from || this.isReachable(id));
      const last = ids.length - 1;
      const position = ids.indexOf(from ?? '');
      const places = { next: position + 1, previous: position < 0 ? last : position - 1, first: 0, last };
      const before = this.at();
      const returns = from === undefined && step === 'next' && before !== undefined && ids.includes(before);
      const next = returns ? before : ids[places[step]];
      if (next === undefined) return false;
      this.focus(next);
      this.reveal(next);
      return true;
    });
  }

  /**
   * Does what a click on the element of an edge does.
   *
   * @param id - the edge
   * @param sample - where the pointer came up
   * @returns whether that is on the edge
   */
  click(id: string, { flow, event }: PointerSample): boolean {
    return untracked(() => {
      const { edges, events, keymap, nodes, options, selection, transactions } = this.runtime;
      const edge = edges.edge(id);
      if (!edge || this.flow.edgeAt(flow) !== id) return false;
      const elementsSelectable = options.get('elementsSelectable')();
      if (isSelectable(edge, elementsSelectable)) selection.setBoxActive(false);
      transactions.commit(
        selectOnClick(
          { nodeIds: nodes.selectedIds(), edgeIds: edges.selectedIds() },
          { kind: 'edge', edge },
          {
            elementsSelectable,
            selectNodesOnDrag: options.get('selectNodesOnDrag')(),
            nodesDraggable: options.get('nodesDraggable')(),
            nodeDragThreshold: options.get('nodeDragThreshold')(),
            multiSelectionActive: keymap.isActive('multi-selection')(),
          },
        ),
        { origin: 'user' },
      );
      events.emit('edgeClick', { event, edge: edges.edge(id) ?? edge });
      if (this.isFocusable(edge)) this.focus(id);
      return true;
    });
  }

  /** An end of an edge is moved, or was. */
  reconnects(id: string, active: boolean): void {
    this.flow.reconnecting.set(active ? id : undefined);
    this.flow.redraw();
  }

  private isFocusable(edge: Edge): boolean {
    return edge.focusable ?? this.edgesFocusable();
  }

  private isReachable(id: string): boolean {
    const edge = this.flow.drawn().has(id) ? this.runtime.edges.edge(id) : undefined;
    return edge !== undefined && this.isFocusable(edge);
  }

  private follow(sample: FocusSample | null): void {
    const owner = sample?.target.owner;
    // When the person goes to another window, the focus comes back with them. Without its element it could not.
    if (sample || this.flow.root.ownerDocument.hasFocus()) {
      this.flow.focusedNode.set(owner?.kind === 'node' ? owner.id : undefined);
    }
    this.isAtStop.set(sample !== null && isTabStop(sample.target));
    const id = owner?.kind === 'edge' && untracked(this.flow.drawn).has(owner.id) ? owner.id : undefined;
    this.focusVisible.set(sample?.fromKeyboard ? id : undefined);
    if (id !== undefined) this.at.set(id);
    const isAt = owner?.kind === 'edge' && owner.id === untracked(this.at);
    this.element = isAt ? (sample?.event.composedPath()[0] as Element) : undefined;
  }

  /** The element of an edge goes. */
  private leave(id: string): void {
    const { element } = this;
    const isHere = element && (element.getRootNode() as Document | ShadowRoot).activeElement === element;
    const isGone = !this.runtime.edges.edge(id);
    if (isGone) this.at.set(undefined);
    if (!isHere) return;
    if (isGone) this.focusStop();
    else this.focusElement(id);
  }

  private focus(id: string): void {
    this.at.set(id);
    // Its element comes with the next render.
    afterNextRender(
      () => {
        this.focusElement(id);
      },
      { injector: this.injector },
    );
  }

  private focusElement(id: string): void {
    const element = this.runtime.elements.elementOf('edge', id) as SVGElement | null;
    element?.focus({ preventScroll: true });
  }

  private focusStop(): void {
    this.stop?.focus({ preventScroll: true });
  }

  /** Brings an edge into view that is outside of it. */
  private reveal(id: string): void {
    const { edges, options, spatial, viewport } = this.runtime;
    const edge = edges.edge(id);
    if (!edge || !options.get('autoPanOnNodeFocus')()) return;
    const { x, y, zoom } = viewport.viewport();
    if (spatial.edgesIn(rectToRendererRect({ x: 0, y: 0, ...viewport.size() }, [x, y, zoom])).includes(id)) return;
    const middle = this.flow.labelPosition(edge);
    if (middle) void viewport.setCenter(middle.x, middle.y, { zoom });
  }
}
