import { DestroyRef, Injector, afterNextRender, inject, untracked, type AfterRenderRef } from '@angular/core';
import { errorMessages, type Dimensions, type NodeChange, type Rect } from '@wireloom/kernel';
import {
  FlowClock,
  FlowDiagnostics,
  FlowMeasurer,
  FlowTransactions,
  HandleRegistry,
  NodesState,
  ViewportState,
  type NodeMeasurement,
} from '../contracts';
import type { Unregister } from '../types';
import { sameSize } from '../utils/equality';
import { injectLazy } from '../utils/inject-lazy';
import { onServer } from '../utils/is-browser';
import { noop } from '../utils/noop';
import { readHandles, readSize } from './read-layout';

/** The size of a container that has none, as upstream. */
const FALLBACK_SIZE = 500;
/**
 * How often new elements are measured in one tick, when the application makes the next one as soon as it hears the
 * size of the last. The rest waits for a frame: Angular takes ten renders in a tick for an endless loop.
 */
const MAX_PASSES = 3;

/** An element whose size is followed. */
interface Observed {
  /** The node, or `null` for the container. */
  readonly id: string | null;
  readonly element: HTMLElement;
  /** The size it was first measured with, until the browser has reported it: `null` from then on. */
  first?: Dimensions | null;
}

/**
 * Measures everything that is due together, in a render hook: a signal may have been written that is not in
 * the DOM yet, and what is written there is rendered in the same tick.
 *
 * - An element that is new is measured in the tick that has made it. A node is hidden until it is measured, so
 *   the browser never paints the hidden one.
 * - A new size and a request ask the clock for a frame first, however many come.
 */
export class DefaultFlowMeasurer extends FlowMeasurer {
  private readonly injector = inject(Injector);
  private readonly clock = inject(FlowClock);
  // These may ask for a measurement themselves.
  private readonly nodes = injectLazy(NodesState);
  private readonly transactions = injectLazy(FlowTransactions);
  private readonly viewport = injectLazy(ViewportState);
  private readonly handles = injectLazy(HandleRegistry);
  private readonly diagnostics = injectLazy(FlowDiagnostics);

  private observer: ResizeObserver | null | undefined;
  private readonly observed = new Map<Element, Observed>();
  /** The nodes by id, and the container as `null`. */
  private readonly targets = new Map<string | null, Observed>();
  private readonly due = new Set<string | null>();
  /** Takes back the frame that will ask for the render hook. */
  private frame: Unregister | null = null;
  /** The render hook that will measure. */
  private hook: AfterRenderRef | null = null;
  /** The passes of the tick that runs. */
  private passes = 0;

  constructor() {
    super();
    // There is no layout.
    onServer(() => {
      this.observeNode = this.observeContainer = () => noop;
      this.request = noop;
    });
    inject(DestroyRef).onDestroy(() => {
      this.stop();
      this.observer?.disconnect();
    });
  }

  override observeNode(id: string, element: HTMLElement): Unregister {
    return this.observe(id, element);
  }

  override observeContainer(element: HTMLElement): Unregister {
    return this.observe(null, element);
  }

  override request(ids: readonly (string | null)[] = [...this.targets.keys()].filter((id) => id !== null)): void {
    for (const id of ids) this.due.add(id);
    // Not when a frame or a render hook is on its way.
    if (this.due.size > 0 && !this.hook)
      this.frame ??= this.clock.frame(() => {
        this.measureAfterRender();
      }, this);
  }

  override flush(): void {
    this.stop();
    untracked(() => {
      this.measure();
    });
  }

  override containerRect(): Rect | null {
    const container = this.targets.get(null);
    if (!container) return null;
    const { left: x, top: y, width, height } = container.element.getBoundingClientRect();
    return { x, y, width, height };
  }

  private observe(id: string | null, element: HTMLElement): Unregister {
    const target: Observed = { id, element };
    this.targets.set(id, target);
    this.observed.set(element, target);
    const observer = this.getObserver();
    // Without an observer there is no layout either: a test in jsdom.
    if (observer) {
      observer.observe(element);
      this.due.add(id);
      if (this.passes < MAX_PASSES) this.measureAfterRender();
      else this.request([]);
    }
    return () => {
      if (this.targets.get(id) === target) {
        this.targets.delete(id);
        this.due.delete(id);
      }
      // The element may have been taken over under another id.
      if (this.observed.get(element) === target) {
        this.observed.delete(element);
        observer?.unobserve(element);
      }
      if (this.due.size === 0) this.stop();
    };
  }

  /** The one observer of the flow, made for its first element. */
  private getObserver(): ResizeObserver | null {
    if (this.observer !== undefined) return this.observer;
    this.observer = null;
    // eslint-disable-next-line wl/fenced-browser-globals -- the server observes nothing, see the constructor
    if (typeof ResizeObserver !== 'undefined') {
      // eslint-disable-next-line wl/fenced-browser-globals -- as above
      this.observer = new ResizeObserver((entries) => {
        for (const { target } of entries) this.resized(target);
      });
    }
    return this.observer;
  }

  private resized(element: Element): void {
    const target = this.observed.get(element);
    if (!target) return;
    const { first } = target;
    target.first = null;
    // The browser reports every element once that it starts to observe. Mostly it is measured by then.
    if (!first || !sameSize(first, readSize(element))) this.request([target.id]);
  }

  /** In the render that runs, or else in the next one. */
  private measureAfterRender(): void {
    // Whoever makes an element may do it in an effect.
    this.hook ??= untracked(() =>
      afterNextRender(
        {
          read: () => {
            if (this.passes++ === 0) {
              queueMicrotask(() => {
                this.passes = 0;
              });
            }
            this.flush();
          },
        },
        { injector: this.injector },
      ),
    );
  }

  private stop(): void {
    this.frame?.();
    this.hook?.destroy();
    this.frame = this.hook = null;
  }

  /** One pass: reads everything, then writes everything. */
  private measure(): void {
    const container = this.due.delete(null) && this.targets.get(null);
    const ids = [...this.due] as string[];
    this.due.clear();

    const size = container && this.readContainer(container);
    const nodes = this.readNodes(ids);

    if (size) {
      if (size.width === 0 || size.height === 0) this.diagnostics().report('004', errorMessages.error004());
      this.writeContainerSize({ width: size.width || FALLBACK_SIZE, height: size.height || FALLBACK_SIZE });
    }
    if (nodes.length > 0) this.writeNodes(nodes);
  }

  private readContainer(container: Observed): Dimensions | null {
    const { element } = container;
    // A container that is not shown, in a closed tab for example, keeps its size.
    if ('checkVisibility' in element && !element.checkVisibility()) return null;
    return this.read(container);
  }

  private readNodes(ids: readonly string[]): Required<NodeMeasurement>[] {
    if (ids.length === 0) return [];
    const { zoom } = this.viewport().viewport();
    return ids.flatMap((id) => {
      const observed = this.targets.get(id);
      const node = this.nodes().node(id);
      if (!observed || !node || node.hidden) return [];
      const dimensions = this.read(observed);
      // Not shown: it is measured when it gets a size.
      if (dimensions.width === 0 || dimensions.height === 0) return [];
      return [{ id, dimensions, handles: readHandles(observed.element, this.handles().handlesOf(id), zoom) }];
    });
  }

  private read(target: Observed): Dimensions {
    const size = readSize(target.element);
    if (target.first === undefined) target.first = size;
    return size;
  }

  private writeNodes(measurements: readonly Required<NodeMeasurement>[]): void {
    const nodes = this.nodes();
    const nodeChanges = measurements.flatMap(({ id, dimensions }): NodeChange[] =>
      sameSize(nodes.node(id)?.measured, dimensions) ? [] : [{ id, type: 'dimensions', dimensions }],
    );
    // First the runtime state, so a handler of `(nodeChanges)` finds the new sizes in the flow, and a
    // controlled application that ignores the changes has them as well.
    nodes.setMeasurements(measurements);
    if (nodeChanges.length > 0) this.transactions().commit({ nodeChanges }, { label: 'measure' });
  }

  private writeContainerSize(size: Dimensions): void {
    untracked(() => {
      this.viewport().setSize(size);
    });
  }
}
