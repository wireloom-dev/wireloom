import { DOCUMENT } from '@angular/common';
import {
  DestroyRef,
  Injector,
  afterRenderEffect,
  computed,
  effect,
  inject,
  linkedSignal,
  signal,
  untracked,
} from '@angular/core';
import {
  constrain,
  defaults,
  getViewportForBounds,
  getViewportForCenter,
  pointToRendererPoint,
  rendererPointToPoint,
  scaleBy,
  scaleTo,
  translateBy,
  type Dimensions,
  type FitBoundsOptions,
  type Rect,
  type SetCenterOptions,
  type Viewport,
  type ViewportConstraints,
  type ViewportHelperFunctionOptions,
  type XYPosition,
} from '@wireloom/kernel';
import {
  FlowClock,
  FlowEvents,
  FlowMeasurer,
  FlowOptions,
  NodesState,
  ViewportState,
  type ViewportMovement,
  type ViewportSource,
} from '../../contracts';
import type { ScreenToFlowOptions, Unregister } from '../../types';
import { sameViewport } from '../../utils/equality';
import { injectLazy } from '../../utils/inject-lazy';
import { injectIsBrowser } from '../../utils/is-browser';
import { getFirstFit } from './first-fit';
import { Transitions, type Target, type TransitionOptions } from './transitions';

const unknownSize: Dimensions = { width: 0, height: 0 };

const isKnown = ({ width, height }: Dimensions): boolean => width > 0 && height > 0;

/** What the default viewport is made of. */
interface DefaultSource {
  readonly connection: ViewportSource | null;
  readonly measured: Dimensions;
  readonly viewport: Viewport;
}

/**
 * The viewport: one value, wherever it comes from.
 *
 * A bound viewport takes over whenever the application passes another one. In between the flow keeps its
 * own changes, unless it is `controlled`: then what is bound is shown, and a change is only proposed.
 */
export class DefaultViewportState extends ViewportState {
  private readonly browser = injectIsBrowser();
  private readonly view = inject(DOCUMENT).defaultView as Partial<Window> | null;
  private readonly injector = inject(Injector);
  private readonly events = inject(FlowEvents);
  // It writes the size of the container here, so each needs the other.
  private readonly measurer = injectLazy(FlowMeasurer);
  private readonly options = inject(FlowOptions);
  private readonly defaultViewport = this.options.get('defaultViewport');
  private readonly controlled = this.options.get('controlled');
  private readonly fitView = this.options.get('fitView');
  private readonly fitViewOptions = this.options.get('fitViewOptions');
  private readonly nodes = injectLazy(NodesState);
  private readonly minZoom = this.options.get('minZoom');
  private readonly maxZoom = this.options.get('maxZoom');
  private readonly translateExtent = this.options.get('translateExtent');

  private readonly width = this.options.get('width');
  private readonly height = this.options.get('height');
  private readonly measured = signal(unknownSize);
  /**
   * What was measured, and until then what the options say. Worked out when it is read and not written by an
   * effect: below a provider that would run before the flow has its inputs, and the first pass in the browser
   * would render another part of the flow than the server did.
   */
  override readonly size = computed(() => {
    const [measured, width, height] = [this.measured(), this.width(), this.height()];
    return isKnown(measured) || width === undefined || height === undefined ? measured : { width, height };
  });
  private readonly limits = computed((): ViewportConstraints => ({
    size: this.size(),
    minZoom: this.minZoom(),
    maxZoom: this.maxZoom(),
    translateExtent: this.translateExtent(),
  }));

  private readonly source = signal<ViewportSource | null>(null);
  private readonly bound = computed(() => this.source()?.value());
  /** The viewport of a parent that decides itself. */
  private readonly held = computed(() => (this.controlled() ? this.bound() : undefined));
  /** Where the flow has moved to since the application last passed a viewport. */
  private readonly own = linkedSignal<unknown, Viewport | undefined>({
    source: () => ({ connection: this.source(), bound: this.bound() }),
    computation: () => undefined,
  });
  /** Whether the flow has moved at all. */
  private readonly moved = signal(false);
  /** Where `fitView` puts the flow until something moves it. It wins over a bound viewport, as the fit itself will. */
  private readonly firstFit = computed(() =>
    this.fitView() && !this.moved() && !this.held() && isKnown(this.size())
      ? getFirstFit(this.nodes(), this.limits(), this.fitViewOptions())
      : null,
  );
  /** The default viewport within the limits. As upstream it is not read again once the container is measured. */
  private readonly initial = linkedSignal<DefaultSource, { readonly viewport: Viewport; readonly final: boolean }>({
    source: () => {
      const { size, minZoom, maxZoom, translateExtent } = this.limits();
      const viewport = constrain(this.defaultViewport(), size, minZoom, maxZoom, translateExtent);
      return { connection: this.source(), measured: this.measured(), viewport };
    },
    computation: ({ connection, measured, viewport }, previous) =>
      previous?.value.final && previous.source.connection === connection
        ? previous.value
        : { viewport, final: isKnown(measured) },
  });
  private readonly fitted = signal(false);

  override readonly viewport = computed(
    () => this.held() ?? this.own() ?? this.firstFit() ?? this.bound() ?? this.initial().viewport,
  );
  override readonly initialized = computed(() => isKnown(this.size()) && (this.fitted() || !this.fitView()));
  private readonly transform = computed(() => {
    const { x, y, zoom } = this.viewport();
    return `translate(${x.toString()}px, ${y.toString()}px) scale(${zoom.toString()})`;
  });

  /** The elements that show the viewport, with the transform they were given. */
  private readonly elements = new Map<HTMLElement, string>();
  /** How the program had its last move interpolated. As upstream, a double click does it the same way. */
  private interpolate: TransitionOptions['interpolate'];
  /** The movements and the transition under way. All that overlap have one start and one end. */
  private readonly moving = new Set<object>();
  /** What was shown last, and what the application had bound before that. */
  private shown: { readonly viewport: Viewport; readonly bound: Viewport | undefined } | null = null;
  private readonly transitions = new Transitions(inject(FlowClock), {
    viewport: () => this.now(),
    size: () => untracked(this.size),
    replaced: () => {
      const { shown } = this;
      const bound = untracked(this.bound);
      return Boolean(shown && bound && bound !== shown.bound && !sameViewport(bound, shown.viewport));
    },
    begin: (event) => {
      this.begin(this.transitions, event);
    },
    show: (viewport, event) => {
      this.show(viewport, event);
    },
    end: (event) => {
      this.end(this.transitions, event);
    },
  });

  constructor() {
    super();
    inject(DestroyRef).onDestroy(() => {
      this.stopSilently();
    });
  }

  override setViewport(viewport: Viewport, options?: TransitionOptions): Promise<boolean> {
    return this.moveTo(() => viewport, options);
  }
  override zoomBy(factor: number, options?: ViewportHelperFunctionOptions): Promise<boolean> {
    return this.moveTo((from) => scaleBy(from, factor, untracked(this.limits)), options);
  }
  override zoomTo(zoom: number, options?: ViewportHelperFunctionOptions): Promise<boolean> {
    return this.moveTo((from) => scaleTo(from, zoom, untracked(this.limits)), options);
  }
  override setCenter(x: number, y: number, options: SetCenterOptions = {}): Promise<boolean> {
    const { size, maxZoom } = untracked(this.limits);
    return this.showIn(size, getViewportForCenter({ x, y }, options.zoom ?? maxZoom, size), options);
  }
  override fitBounds(bounds: Rect, options: FitBoundsOptions = {}): Promise<boolean> {
    const { size, minZoom, maxZoom } = untracked(this.limits);
    const padding = options.padding ?? defaults.fitViewPadding;
    const target = getViewportForBounds(bounds, size.width, size.height, minZoom, maxZoom, padding);
    return this.showIn(size, target, options);
  }

  override panBy(delta: Readonly<XYPosition>): XYPosition {
    const from = this.now();
    const to = translateBy(from, delta, untracked(this.limits));
    void this.moveTo(() => to);
    return { x: to.x - from.x, y: to.y - from.y };
  }

  override beginMovement(event: MouseEvent | null, viewport?: Viewport): ViewportMovement {
    this.transitions.stop();
    const movement: ViewportMovement = {
      update: (viewport, cause) => {
        if (this.moving.has(movement)) this.show(viewport, cause);
      },
      end: (cause) => {
        this.end(movement, cause);
      },
    };
    this.begin(movement, event, viewport);
    return movement;
  }

  override stop(): void {
    this.transitions.stop();
  }

  override screenToFlowPosition(position: Readonly<XYPosition>, options: ScreenToFlowOptions = {}): XYPosition {
    const container = this.measurer().containerRect();
    // As upstream, while there is no element.
    if (!container) return position;
    const { x, y, zoom } = this.now();
    const {
      snapToGrid = untracked(this.options.get('snapToGrid')),
      snapGrid = untracked(this.options.get('snapGrid')),
    } = options;
    const point = { x: position.x - container.x, y: position.y - container.y };
    return pointToRendererPoint(point, [x, y, zoom], snapToGrid, snapGrid);
  }

  override flowToScreenPosition(position: Readonly<XYPosition>): XYPosition {
    const container = this.measurer().containerRect();
    if (!container) return position;
    const { x, y, zoom } = this.now();
    const point = rendererPointToPoint(position, [x, y, zoom]);
    return { x: point.x + container.x, y: point.y + container.y };
  }

  override setSize(size: Dimensions): void {
    this.measured.set(size);
  }

  override markInitialized(): void {
    this.fitted.set(true);
  }

  override attachElement(element: HTMLElement): Unregister {
    this.elements.set(element, '');
    const { injector } = this;
    const write = (): void => {
      this.write(this.transform());
    };
    // For the first render, and for what changes the viewport from outside: the application, an option, the
    // first size. In the browser after the inputs are set, so that hydration finds the transform it renders.
    const following = this.browser ? afterRenderEffect({ write }, { injector }) : effect(write, { injector });
    return () => {
      following.destroy();
      this.elements.delete(element);
    };
  }

  override connect(source: ViewportSource): Unregister {
    this.source.set(source);
    return () => {
      if (untracked(this.source) === source) this.source.set(null);
    };
  }

  /** Forgets the flow, so that the next one in a provider starts anew. */
  reset(): void {
    this.stopSilently();
    this.source.set(null);
    this.own.set(undefined);
    this.moved.set(false);
    this.measured.set(unknownSize);
    this.fitted.set(false);
    this.interpolate = undefined;
  }

  /** Ends the transitions of a flow that goes. There is nobody left to tell but who waits for the promise. */
  private stopSilently(): void {
    this.moving.clear();
    this.transitions.stop();
    this.shown = null;
  }

  private now(): Viewport {
    return untracked(this.viewport);
  }

  /** Shows what was worked out for a size. As upstream, nothing happens until there is one. */
  private showIn(size: Dimensions, target: Viewport, options: ViewportHelperFunctionOptions): Promise<boolean> {
    return isKnown(size) ? this.setViewport(target, options) : Promise.resolve(false);
  }

  /** A move by the program, or with an event by a double click. */
  private moveTo(target: Target, options: TransitionOptions = {}): Promise<boolean> {
    const { duration = 0, event = null } = options;
    if (!event) this.interpolate = options.interpolate;
    // The clock of a server stands still. Who asks for less motion is there at once.
    if (duration > 0 && this.browser && !this.view?.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      return this.transitions.start(target, { ...options, interpolate: this.interpolate });
    }
    this.transitions.stop();
    const from = this.now();
    const to = target(from);
    // The application has not heard of the first fit, so arriving there is a move.
    if (!sameViewport(from, to) || untracked(this.firstFit)) {
      const move = {};
      this.begin(move, event);
      this.show(to, event);
      this.end(move, event);
    }
    return Promise.resolve(true);
  }

  private begin(movement: object, event: MouseEvent | null, first?: Viewport): void {
    this.moving.add(movement);
    if (this.moving.size > 1) {
      if (first) this.show(first, event);
      return;
    }
    this.shown = null;
    if (first) this.apply(first);
    this.events.emit('moveStart', { event, viewport: first ?? this.now() });
  }

  private show(viewport: Viewport, event: MouseEvent | null): void {
    this.apply(viewport);
    this.events.emit('move', { event, viewport });
  }

  /** Shows a viewport and hands it to the application. In a controlled flow only the second. */
  private apply(viewport: Viewport): void {
    const source = untracked(this.source);
    const bound = untracked(this.bound);
    this.shown = { viewport, bound };
    if (!untracked(this.held)) {
      // The flow was fitted already, by the sizes of its nodes. What moves it from there comes after the first fit.
      if (untracked(this.firstFit)) this.markInitialized();
      this.own.set(viewport);
      this.moved.set(true);
      this.write(untracked(this.transform));
    }
    source?.write(viewport);
  }

  private end(movement: object, event: MouseEvent | null): void {
    if (!this.moving.delete(movement) || this.moving.size > 0) return;
    this.events.emit('moveEnd', { event, viewport: this.shown?.viewport ?? this.now() });
  }

  /** The one place that writes the transform. */
  private write(transform: string): void {
    for (const [element, written] of this.elements) {
      if (written === transform) continue;
      element.style.transform = transform;
      this.elements.set(element, transform);
    }
  }
}
