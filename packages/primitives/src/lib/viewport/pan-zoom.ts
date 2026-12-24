import { inject, untracked } from '@angular/core';
import {
  canPanZoom,
  defaults,
  panZoomSession,
  type PanZoomInput,
  type PanZoomOptions,
  type PanZoomState,
  type SampleTarget,
  type Viewport,
  type XYPosition,
} from '@wireloom/kernel';
import {
  FlowClock,
  FlowEvents,
  FlowMeasurer,
  FlowOptions,
  InteractionState,
  Keymap,
  NodesState,
  ViewportState,
  type ViewportMovement,
} from '../contracts';
import type { FlowTarget, PointerSample, TargetEvent, WheelSample } from '../types';
import { injectLazy } from '../utils/inject-lazy';
import { injectIsMac } from '../utils/is-mac';
import { noop } from '../utils/noop';

type Step = NonNullable<ReturnType<typeof panZoomSession.start>>;
type Input = PanZoomInput extends infer Each ? (Each extends PanZoomInput ? Omit<Each, 'previous'> : never) : never;

const isSame = (a: Viewport, b: Viewport): boolean => a.x === b.x && a.y === b.y && a.zoom === b.zoom;
const isPane = ({ part }: FlowTarget): boolean => part.kind === 'pane' || part.kind === 'root';

/**
 * The pan and zoom session of a flow. The gestures of this directory share it, because the wheel turns
 * during a drag and a second finger makes a pinch of a pan.
 *
 * The kernel decides what a sample means. This class gives it the options as they are, and carries out
 * what it asks for.
 */
export class PanZoom {
  private readonly viewport = inject(ViewportState);
  private readonly events = inject(FlowEvents);
  private readonly clock = inject(FlowClock);
  private readonly measurer = inject(FlowMeasurer);
  private readonly nodes = inject(NodesState);
  private readonly interaction = inject(InteractionState);
  private readonly isMac = injectIsMac();

  private readonly options = inject(FlowOptions);
  private readonly panOnDrag = this.options.get('panOnDrag');
  private readonly panOnScroll = this.options.get('panOnScroll');
  private readonly panOnScrollMode = this.options.get('panOnScrollMode');
  private readonly panOnScrollSpeed = this.options.get('panOnScrollSpeed');
  private readonly zoomOnScroll = this.options.get('zoomOnScroll');
  private readonly zoomOnPinch = this.options.get('zoomOnPinch');
  private readonly zoomOnDoubleClick = this.options.get('zoomOnDoubleClick');
  private readonly preventScrolling = this.options.get('preventScrolling');
  private readonly paneDragThreshold = this.options.get('paneDragThreshold');
  private readonly minZoom = this.options.get('minZoom');
  private readonly maxZoom = this.options.get('maxZoom');
  private readonly translateExtent = this.options.get('translateExtent');
  private readonly nodesDraggable = this.options.get('nodesDraggable');

  // A flow without input, as on the server, needs no keymap. A gesture that is cancelled because the flow
  // ends needs the one it had, so it is kept.
  private readonly findKeymap = injectLazy(Keymap);
  private keymap: Keymap | undefined;

  private state: PanZoomState | null = null;
  private movement: ViewportMovement | null = null;
  /** The viewport that was shown last, and the one a controlled flow still has instead. */
  private proposal: { readonly viewport: Viewport; readonly unanswered: Viewport | null } | null = null;
  private cancelWake = noop;
  private turned: WheelSample | null = null;
  /** Browsers may add a double click to a double tap. */
  private doubleTapped = -Infinity;
  /** The pointers the session has accepted and not seen come up. */
  private readonly held = new Set<number>();

  /** How many pixels a press moves before it pans. */
  threshold(): number {
    return Math.max(0, untracked(this.paneDragThreshold));
  }

  /** Whether a press would pan or pinch. Changes nothing. */
  accepts(sample: PointerSample): boolean {
    return this.start(this.pressOf(sample)) !== null;
  }

  /** Whether a finger on the screen may pinch with another one. Changes nothing. */
  pinches(sample: PointerSample): boolean {
    const { noPan = false } = this.targetFor(sample.target);
    const { options } = this.context();
    const second = { type: 'touch', button: 0, control: sample.modifiers.control, touches: 2 } as const;
    return canPanZoom(second, { noPan, noWheel: false, nodeLike: false }, options, options) === 'accept';
  }

  /** The last turn of the wheel that moved the viewport. */
  get lastTurn(): WheelSample | null {
    return this.turned;
  }

  /** Whether a finger the session has accepted is down. */
  holds(pointerId: number): boolean {
    return this.held.has(pointerId);
  }

  /** A pointer goes down. `on` is where the press counts, when that is not where it is. */
  press(sample: PointerSample, on: FlowTarget = sample.target): void {
    const step = this.start(this.pressOf({ ...sample, target: on }));
    if (!step) return;
    this.held.add(sample.pointerId);
    this.apply(step, sample.event);
  }

  move(sample: PointerSample): void {
    if (this.state) this.apply(panZoomSession.move(this.state, sample, this.context()), sample.event);
  }

  /** A pointer comes up. */
  lift(sample: PointerSample): void {
    this.held.delete(sample.pointerId);
    if (!this.state) return;
    const step = panZoomSession.end(this.state, sample, this.context());
    if (step.effects.some((effect) => effect.type === 'viewport')) this.doubleTapped = sample.time;
    this.apply(step, sample.event);
  }

  /** Ends everything where it is. */
  cancel(): void {
    this.held.clear();
    if (this.state) this.apply(panZoomSession.cancel(this.state, this.context()), null);
  }

  /** Whether the wheel moves the viewport now instead of zooming it. The table of the kernel knows. */
  wheelPans(): boolean {
    const wheel = { type: 'wheel', button: 0, control: false, touches: 0 } as const;
    const anywhere = { noPan: false, noWheel: false, nodeLike: false };
    const options = this.context().options;
    // Without `preventScrolling` a wheel that would zoom is left to the page, so only panning is accepted.
    return canPanZoom(wheel, anywhere, { ...options, preventScrolling: false }, options) === 'accept';
  }

  /** Whether the turn of the wheel was for the viewport. */
  wheel(sample: WheelSample): boolean {
    const step = this.start({ type: 'wheel', sample });
    if (step) this.apply(step, sample.event, sample);
    // As upstream, where a wheel that moves the viewport goes no further and never reaches the pane.
    const turned = step?.effects.some(({ type }) => type === 'viewport') ?? false;
    if (turned) this.turned = sample;
    else if (isPane(sample.target)) this.events.emit('paneScroll', sample.event);
    return step !== null;
  }

  /** Whether the double click was for the viewport. */
  doubleClick({ target, event }: TargetEvent): boolean {
    const time = this.clock.now();
    if (time - this.doubleTapped < defaults.doubleTapDelay) return false;
    const { x, y } = this.measurer.containerRect() ?? { x: 0, y: 0 };
    const step = this.start({
      type: 'doubleClick',
      sample: {
        container: { x: event.clientX - x, y: event.clientY - y },
        modifiers: { shift: event.shiftKey, control: event.ctrlKey, alt: event.altKey, meta: event.metaKey },
        target: this.targetFor(target),
        time,
      },
    });
    if (step) this.apply(step, event, event);
    return step !== null;
  }

  /** Forgets the flow, for the next one in a provider. */
  reset(): void {
    this.cancelWake();
    this.state = null;
    this.movement = null;
    this.proposal = null;
    this.turned = null;
    this.doubleTapped = -Infinity;
    this.held.clear();
  }

  private start(input: Input): Step | null {
    return panZoomSession.start({ ...input, previous: this.state }, this.context());
  }

  private pressOf(sample: PointerSample): Input {
    const { target } = sample;
    return {
      type: 'press',
      sample: { ...sample, target: this.targetFor(target) },
      onNodesSelection: target.part.kind === 'nodes-selection',
    };
  }

  /** A node that can be dragged keeps a press and a double click for itself, also where a gesture is slower. */
  private targetFor(target: FlowTarget): SampleTarget {
    const { owner } = target;
    if (owner?.kind !== 'node') return target;
    const draggable = untracked(() => this.nodes.node(owner.id)?.draggable ?? this.nodesDraggable());
    return draggable ? { ...target, noPan: true } : target;
  }

  private context(): Parameters<typeof panZoomSession.start>[1] {
    return untracked(() => ({
      viewport: this.current(),
      geometry: { size: this.viewport.size() },
      options: this.readOptions(),
    }));
  }

  private readOptions(): PanZoomOptions {
    const keymap = (this.keymap ??= this.findKeymap());
    return {
      panOnDrag: this.panOnDrag(),
      panOnScroll: this.panOnScroll(),
      panOnScrollMode: this.panOnScrollMode(),
      panOnScrollSpeed: this.panOnScrollSpeed(),
      zoomOnScroll: this.zoomOnScroll(),
      zoomOnPinch: this.zoomOnPinch(),
      zoomOnDoubleClick: this.zoomOnDoubleClick(),
      preventScrolling: this.preventScrolling(),
      paneDragThreshold: this.paneDragThreshold(),
      minZoom: this.minZoom(),
      maxZoom: this.maxZoom(),
      translateExtent: this.translateExtent(),
      selectionKeyPressed: keymap.isActive('selection')(),
      panActivationKeyPressed: keymap.isActive('pan')(),
      zoomActivationKeyPressed: keymap.isActive('zoom')(),
      userSelectionActive: this.interaction.selecting(),
      connectionInProgress: this.interaction.connecting(),
      isMac: this.isMac,
    };
  }

  /**
   * The viewport the session goes on from. It knows its own by identity, which an application that binds
   * the viewport may not keep. A parent that has not answered yet, or does not want to, is no change
   * either: the samples of one gesture add up, as upstream.
   */
  private current(): Viewport {
    const now = this.viewport.viewport();
    const { proposal } = this;
    return proposal && (now === proposal.unanswered || isSame(now, proposal.viewport)) ? proposal.viewport : now;
  }

  private propose(viewport: Viewport, show: () => void): void {
    const before = untracked(this.viewport.viewport);
    show();
    const after = untracked(this.viewport.viewport);
    this.proposal = { viewport, unanswered: after === before ? before : null };
  }

  /** Carries out what the session asks for. A handler it tells may feed the session again. */
  private apply(step: Step, cause: MouseEvent | null, input?: Pick<Event, 'preventDefault'>): void {
    const viewport = untracked(() => this.current());
    this.state = step.state;
    this.cancelWake();
    for (const effect of step.effects) {
      switch (effect.type) {
        case 'viewport': {
          if (effect.interrupt) this.viewport.stop();
          // Without a duration the event that follows carries it.
          if (effect.duration) this.zoom(effect.viewport, effect.duration, effect.point, cause);
          break;
        }
        case 'wake':
          this.cancelWake = this.clock.timeout((time) => {
            this.wake(time);
          }, effect.delay);
          break;
        case 'preventDefault':
          input?.preventDefault();
          break;
        case 'event': {
          const event = (effect.sample as PointerSample | WheelSample | null)?.event ?? null;
          if (effect.name === 'moveStart' && !this.movement) this.begin(effect.detail, viewport, event);
          else if (effect.name === 'move' || (effect.name === 'moveStart' && effect.detail !== viewport)) {
            this.propose(effect.detail, () => this.movement?.update(effect.detail, event));
          } else if (effect.name === 'moveEnd') {
            this.movement?.end(event);
            this.movement = null;
            this.proposal = null;
          } else if (effect.name === 'paneContextMenu' && event) this.reportMenu(effect.sample as PointerSample);
        }
      }
    }
  }

  /** As upstream, the first turn of a wheel that pans is a start alone, which shows the viewport after it. */
  private begin(next: Viewport, now: Viewport, event: MouseEvent | null): void {
    if (next === now) this.movement = this.viewport.beginMovement(event);
    else {
      this.propose(next, () => {
        this.movement = this.viewport.beginMovement(event, next);
      });
    }
  }

  private wake(time: number): void {
    if (!this.state) return;
    this.apply(panZoomSession.tick(this.state, { time, viewportDelta: { x: 0, y: 0 } }, this.context()), null);
  }

  /** A double click or a double tap. */
  private zoom(
    viewport: Viewport,
    duration: number,
    point: Readonly<XYPosition> | undefined,
    event: MouseEvent | null,
  ): void {
    void this.viewport.setViewport(viewport, { duration, ...(point && { point }), ...(event && { event }) });
  }

  /** The input pipeline leaves the menu to the pan where the right button pans, but only on the pane. */
  private reportMenu({ target, event }: PointerSample): void {
    if (isPane(target)) this.events.emit('paneContextMenu', event);
  }
}
