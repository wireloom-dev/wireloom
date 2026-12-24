import { DestroyRef, Injector, afterNextRender, effect, inject, untracked } from '@angular/core';
import { errorMessages, type Dimensions, type NodeChange, type Rect } from '@wireloom/kernel';
import {
  FlowClock,
  FlowDiagnostics,
  FlowMeasurer,
  FlowOptions,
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

/** An element whose size is followed. */
interface Observed {
  /** The node, or `null` for the container. */
  readonly id: string | null;
  readonly element: HTMLElement;
  /** The size it was last measured with. */
  size?: Dimensions;
  /** Whether the browser has reported it. It does so once for every element it starts to observe. */
  reported: boolean;
}

/**
 * Measures everything that is due in one frame together.
 *
 * What becomes due asks the clock for a frame. The frame does not read: a signal may have been
 * written that is not in the DOM yet. It registers a render hook, which reads after Angular has
 * rendered, and what is written there is rendered in the same tick.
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
  private readonly observedNodes = new Map<string, Observed>();
  private container: Observed | null = null;

  private readonly dueNodes = new Set<string>();
  private containerDue = false;
  /** Takes back the frame or the render hook that will measure. */
  private cancel: Unregister | null = null;

  constructor() {
    super();
    // There is no layout.
    onServer(() => {
      this.observeNode = this.observeContainer = () => noop;
      this.request = noop;
    });
    const options = inject(FlowOptions);
    const width = options.get('width');
    const height = options.get('height');
    // The inputs are set after the flow has started, and the viewport takes its size from here only.
    effect(() => {
      const size = { width: width(), height: height() };
      if (size.width === undefined || size.height === undefined || this.container?.size) return;
      this.writeContainerSize(size as Dimensions);
    });
    inject(DestroyRef).onDestroy(() => {
      this.cancel?.();
      this.observer?.disconnect();
    });
  }

  override observeNode(id: string, element: HTMLElement): Unregister {
    const node: Observed = { id, element, reported: false };
    this.observedNodes.set(id, node);
    const end = this.observe(node);
    return () => {
      if (this.observedNodes.get(id) === node) {
        this.observedNodes.delete(id);
        this.dueNodes.delete(id);
      }
      end();
    };
  }

  override observeContainer(element: HTMLElement): Unregister {
    const container: Observed = { id: null, element, reported: false };
    this.container = container;
    const end = this.observe(container);
    return () => {
      if (this.container === container) {
        this.container = null;
        this.containerDue = false;
      }
      end();
    };
  }

  override request(ids: readonly string[] = [...this.observedNodes.keys()]): void {
    for (const id of ids) this.dueNodes.add(id);
    this.schedule();
  }

  override flush(): void {
    this.cancel?.();
    this.cancel = null;
    untracked(() => {
      this.measure();
    });
  }

  override containerRect(): Rect | null {
    if (!this.container) return null;
    const { left: x, top: y, width, height } = this.container.element.getBoundingClientRect();
    return { x, y, width, height };
  }

  private observe(target: Observed): Unregister {
    const { element } = target;
    this.observed.set(element, target);
    const observer = this.getObserver();
    // Without an observer there is no layout either: a test in jsdom.
    if (observer) {
      observer.observe(element);
      this.markDue(target);
    }
    return () => {
      // The element may have been taken over under another id.
      if (this.observed.get(element) === target) {
        this.observed.delete(element);
        observer?.unobserve(element);
      }
      this.settle();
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
    const first = !target.reported;
    target.reported = true;
    // The first report tells what the measurement of a new element may already have found out.
    if (first && target.size && sameSize(target.size, readSize(element))) return;
    this.markDue(target);
  }

  private markDue({ id }: Observed): void {
    if (id === null) this.containerDue = true;
    else this.dueNodes.add(id);
    this.schedule();
  }

  private schedule(): void {
    if (this.cancel || !this.isDue()) return;
    this.cancel = this.clock.frame(() => {
      const hook = afterNextRender(
        {
          read: () => {
            this.cancel = null;
            this.measure();
          },
        },
        { injector: this.injector },
      );
      this.cancel = () => {
        hook.destroy();
      };
    }, this);
  }

  /** Takes the frame back when nothing is due any more. */
  private settle(): void {
    if (this.isDue()) return;
    this.cancel?.();
    this.cancel = null;
  }

  private isDue(): boolean {
    return this.containerDue || this.dueNodes.size > 0;
  }

  /** One pass: reads everything, then writes everything. */
  private measure(): void {
    const container = this.containerDue ? this.container : null;
    const ids = [...this.dueNodes];
    this.containerDue = false;
    this.dueNodes.clear();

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
    container.size = readSize(element);
    return container.size;
  }

  private readNodes(ids: readonly string[]): Required<NodeMeasurement>[] {
    if (ids.length === 0) return [];
    const { zoom } = this.viewport().viewport();
    return ids.flatMap((id) => {
      const observed = this.observedNodes.get(id);
      const node = this.nodes().node(id);
      if (!observed || !node || node.hidden) return [];
      const dimensions = readSize(observed.element);
      // Not shown: it is measured when it gets a size.
      if (dimensions.width === 0 || dimensions.height === 0) return [];
      observed.size = dimensions;
      return [{ id, dimensions, handles: readHandles(observed.element, this.handles().handlesOf(id), zoom) }];
    });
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
