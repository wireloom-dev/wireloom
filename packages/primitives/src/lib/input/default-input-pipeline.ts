import { DestroyRef, inject, untracked } from '@angular/core';
import type { XYPosition } from '@wireloom/kernel';
import {
  EdgesState,
  ElementRegistry,
  FlowClock,
  FlowDiagnostics,
  InputPipeline,
  Keymap,
  NodesState,
  ViewportState,
} from '../contracts';
import type {
  FlowGesture,
  FlowPart,
  FlowPartKind,
  FlowTarget,
  FocusSample,
  KeySample,
  PointerSample,
  TargetEvent,
  TargetEventType,
  Unregister,
  WheelSample,
} from '../types';
import { injectLazy } from '../utils/inject-lazy';
import { onServer } from '../utils/is-browser';
import { KeyEvents } from '../utils/key-events';
import { listen } from '../utils/listen';
import { noop } from '../utils/noop';
import { isTyping } from '../utils/is-typing';
import { injectOptionReader } from '../utils/option-reader';
import { GestureArbiter } from './arbiter';
import { DefaultInteractionState } from './default-interaction-state';
import { DefaultElementRegistry, hasVisibleFocus } from './element-registry';
import { GestureList } from './gesture-list';
import { canvasGestures, decidePress } from './rules';
import { Sampler, middleButton, pathAt, pathFrom, pointerTypeOf, rightButton } from './sampler';
import { SimulatedPointer } from './simulated-pointer';
import { nothing, ownerOf, partsOf } from './target';
import { TargetEvents } from './target-events';

/** Set by Angular: `false` in a production build, where everything behind it is left out. */
declare const ngDevMode: unknown;

/** The events an inner flow has taken. A flow inside a node of another one never shares a press with it. */
const taken = new WeakSet<Event>();
/** The elements of the flows that listen. */
const flowRoots = new WeakSet<EventTarget>();

/** Marks an event as handled by the innermost flow. Bubbling reaches that one first. */
function take(event: Event): boolean {
  if (taken.has(event)) return false;
  taken.add(event);
  return true;
}

const aboutElement = (gesture: FlowGesture): boolean => !canvasGestures.has(gesture.name);
/** Parts that go with their node or edge, also when it is only scrolled out of view and not rendered. */
const entityParts: ReadonlySet<FlowPartKind> = new Set(['node', 'edge', 'handle', 'drag-handle', 'reconnect-anchor']);

/**
 * One set of listeners on the element of the flow, whatever it contains (ADR-0014, ADR-0025).
 *
 * A pointer is captured when a gesture starts and not when it goes down: a capture moves the click
 * to the element of the flow, which would break every button inside a node. So nothing ever has to
 * listen on the document or the window for a pointer.
 */
export class DefaultInputPipeline extends InputPipeline {
  private readonly clock = inject(FlowClock);
  private readonly elements = inject(ElementRegistry);
  private readonly ownElements = inject(DefaultElementRegistry);
  private readonly keyEvents = inject(KeyEvents);
  private readonly options = injectOptionReader('keyScope', 'noKeyClass', 'panOnDrag', 'selectionOnDrag');
  // These use the pipeline themselves.
  private readonly keymap = injectLazy(Keymap);
  private readonly nodes = injectLazy(NodesState);
  private readonly edges = injectLazy(EdgesState);
  private readonly viewport = injectLazy(ViewportState);

  private readonly gestures = new GestureList();
  private readonly events = new TargetEvents();
  private readonly keyHandlers = new Set<(sample: KeySample | null) => void>();
  private readonly focusHandlers = new Set<(event: FocusSample | null) => void>();
  private readonly arbiter = new GestureArbiter(this.clock, inject(DefaultInteractionState), {
    gestures: () => this.gestures.all(),
    admits: (gesture, input) => this.admits(gesture, input),
    captured: (pointerId) => {
      this.capture(pointerId);
    },
    released: (pointerId) => {
      this.release(pointerId);
    },
  });

  /** What `dispatch` needs besides, which only tests call. */
  private readonly simulated = ngDevMode
    ? new SimulatedPointer(this.arbiter, this.events, {
        doubleClick: (target, event) => {
          this.doubleClick(target, event);
        },
        isMenuOfPan: (target) => this.isMenuOfPan(target),
      })
    : null;

  /** The elements a pointer went down on, up to the flow. */
  private readonly pressed = new Map<number, readonly EventTarget[]>();
  /** What the press was on that came up last, and whether a gesture had captured it. A click may follow. */
  private released: { readonly target: FlowTarget; readonly captured: boolean } | null = null;
  private root: HTMLElement | undefined;
  private detach: Unregister = noop;

  constructor() {
    super();
    onServer(() => {
      this.attach = () => noop;
    });
    const stop = this.ownElements.onRemoved((element, part) => {
      this.partRemoved(element, part);
    });
    if (ngDevMode) {
      const diagnostics = inject(FlowDiagnostics);
      this.arbiter.trace = (what, gesture, pointerId) => {
        diagnostics.log('gesture', gesture, what, pointerId);
      };
    }
    inject(DestroyRef).onDestroy(() => {
      this.detach();
      this.arbiter.loseAll();
      stop();
    });
  }

  override attach(root: HTMLElement): Unregister {
    this.detach();
    this.root = root;
    flowRoots.add(root);
    const stop = this.listen(root);
    const detach = (): void => {
      if (this.detach !== detach) return;
      this.detach = noop;
      this.arbiter.loseAll();
      stop();
      flowRoots.delete(root);
      this.root = undefined;
    };
    this.detach = detach;
    return detach;
  }

  override addGesture(gesture: FlowGesture): Unregister {
    const remove = this.gestures.add(gesture);
    return () => {
      remove();
      this.arbiter.dropGesture(gesture);
    };
  }

  override onTarget(kind: FlowPartKind, type: TargetEventType, handler: (event: TargetEvent) => void): Unregister {
    return this.events.on(kind, type, handler);
  }

  override onKey(handler: (sample: KeySample | null) => void): Unregister {
    this.keyHandlers.add(handler);
    return () => this.keyHandlers.delete(handler);
  }

  override onFocus(handler: (event: FocusSample | null) => void): Unregister {
    this.focusHandlers.add(handler);
    return () => this.focusHandlers.delete(handler);
  }

  override hitTest(client: Readonly<XYPosition>): FlowTarget {
    const { root } = this;
    return root ? this.elements.resolve(pathAt(root, client), root) : nothing;
  }

  override replay(event: MouseEvent): void {
    const { root } = this;
    // A repeated event has the phase 101, `EventPhase.REPLAY` of Angular. The one that hydrated a deferred block is
    // handed on after it was dispatched, with the phase 0. In the phases 1 to 3 the pipeline hears it itself.
    if (event.eventPhase % 101 || !root || !take(event)) return;
    this.events.report('click', this.elements.resolve(pathFrom(event.target as Node), root), event);
  }

  override dispatch(sample: PointerSample | WheelSample | KeySample): void {
    if (!this.simulated) return;
    if (sample.kind === 'key') this.hearKey(sample);
    else if (sample.kind === 'wheel') this.arbiter.wheel(sample);
    else this.simulated.dispatch(sample);
  }

  private doubleClick(target: FlowTarget, event: MouseEvent): void {
    this.arbiter.doubleClick({ type: 'double-click', part: target.part, target, event });
    this.events.report('double-click', target, event);
  }

  private hearKey(sample: KeySample | null): void {
    // A release is heard wherever it happens, or the key would stay down.
    if (sample?.down && untracked(this.options).keyScope === 'element' && !sample.target) return;
    for (const handler of [...this.keyHandlers]) handler(sample);
  }

  private listen(root: HTMLElement): Unregister {
    const sampler = new Sampler({
      root,
      now: () => this.clock.now(),
      viewport: () => untracked(this.viewport().viewport),
    });
    const targetOf = (event: Event): FlowTarget => this.elements.resolve(event.composedPath(), root);
    /** The target an event itself tells, which is known only while the event is dispatched. */
    const pointer = (
      type: PointerSample['type'],
      event: PointerEvent,
      target: FlowTarget | null = isRetargeted(event) ? null : targetOf(event),
    ): PointerSample =>
      sampler.pointer(type, event, () => target ?? this.hitTest({ x: event.clientX, y: event.clientY }));
    /** A captured pointer, and a finger from the start, report the element they went down on. */
    const isRetargeted = (event: PointerEvent): boolean =>
      this.arbiter.owns(event.pointerId) || pointerTypeOf(event) === 'touch';

    /** The capture of a gesture moves the click that follows to the flow. */
    const clicked = (event: MouseEvent): FlowTarget =>
      this.released?.captured && event.detail > 0
        ? this.hitTest({ x: event.clientX, y: event.clientY })
        : targetOf(event);
    /** Whether the press was on a node a drag could begin on, and came up beside it. As upstream that is no click. */
    const hasLeftNode = (event: MouseEvent): boolean => {
      const { owner, boundaries } = this.released?.target ?? nothing;
      return (
        owner?.kind === 'node' &&
        boundaries.has('nopan') &&
        !boundaries.has('nodrag') &&
        owner.id !== clicked(event).owner?.id
      );
    };

    const stops: Unregister[] = [];
    const on = <Type extends keyof HTMLElementEventMap>(
      type: Type,
      handler: (event: HTMLElementEventMap[Type]) => void,
      options?: AddEventListenerOptions,
    ): void => {
      stops.push(listen(root, type, handler as (event: Event) => void, options));
    };

    on(
      'pointerdown',
      (event) => {
        // The flags of a finger or a pen cannot be relied on.
        if (pointerTypeOf(event) === 'mouse') this.keyEvents.compare(event);
        this.arbiter.newPress();
        this.released = null;
      },
      { capture: true },
    );
    on('pointerdown', (event) => {
      if (!take(event)) return;
      const { pointerId } = event;
      const path = event.composedPath();
      this.arbiter.lose(pointerId);
      this.pressed.set(pointerId, path.slice(0, path.indexOf(root)));
      sampler.measure();
      this.arbiter.down(pointer('down', event, targetOf(event)));
      // The browser would start to scroll by itself. Any other button keeps its default: focus needs it.
      if (event.button === middleButton && (this.arbiter.owns(pointerId) || this.arbiter.isPending(pointerId))) {
        event.preventDefault();
      }
    });
    on('pointermove', (event) => {
      const { pointerId } = event;
      // The mouse came up where the flow could not hear it.
      if (pointerTypeOf(event) === 'mouse' && event.buttons === 0) this.arbiter.lose(pointerId);
      const target = isRetargeted(event) ? null : targetOf(event);
      if (this.arbiter.pressOf(pointerId)) this.arbiter.move(pointer('move', event, target));
      if (target && !this.arbiter.owns(pointerId)) this.events.hover(target, event);
    });
    on('pointerup', (event) => {
      const press = this.arbiter.pressOf(event.pointerId);
      if (!press) return;
      this.released = { target: press.target, captured: this.arbiter.owns(event.pointerId) };
      this.arbiter.up(pointer('up', event));
    });
    on('pointercancel', (event) => {
      this.arbiter.lose(event.pointerId);
    });
    on('lostpointercapture', (event) => {
      // The one a finger has on the element it went down on ends here too, and means nothing.
      if (event.target === root) this.arbiter.lose(event.pointerId);
    });
    on('dragstart', (event) => {
      // The browser would drag what the last press selected, and take the pointer from the gesture.
      if ([...this.pressed.keys()].some((id) => this.arbiter.owns(id) || this.arbiter.isPending(id)))
        event.preventDefault();
    });
    on('pointerleave', (event) => {
      const { pointerId } = event;
      if (this.arbiter.owns(pointerId)) return;
      // A quick flick leaves the flow before it has crossed a threshold. The release of a pointer that no
      // gesture waits for would not be heard.
      if (event.buttons !== 0 && this.arbiter.isPending(pointerId)) this.capture(pointerId);
      else this.arbiter.lose(pointerId);
      this.events.hover(null, event);
    });
    on(
      'wheel',
      (event) => {
        this.keyEvents.compare(event);
        if (!take(event)) return;
        sampler.measure();
        this.arbiter.wheel(sampler.wheel(event, targetOf(event)));
      },
      { passive: false },
    );
    on(
      'click',
      (event) => {
        // A click made with the keyboard or by a program has no detail, and follows no drag.
        if (event.detail === 0 || !(this.arbiter.endedGesture || hasLeftNode(event))) return;
        event.preventDefault();
        event.stopImmediatePropagation();
      },
      { capture: true },
    );
    on('click', (event) => {
      if (take(event)) this.events.report('click', clicked(event), event);
    });
    on('dblclick', (event) => {
      if (take(event) && !this.arbiter.endedGesture) this.doubleClick(targetOf(event), event);
    });
    on('contextmenu', (event) => {
      if (!take(event)) return;
      const right = event.button === rightButton;
      const target = targetOf(event);
      // The menu would interrupt the gesture, belongs to the drag that has just ended, or is the pan's to report.
      if (this.arbiter.busy || (right && (this.arbiter.endedGesture || this.isMenuOfPan(target))))
        event.preventDefault();
      else this.events.report('context-menu', target, event);
    });
    on('focusin', (event) => {
      const [element] = event.composedPath();
      if (!element) return;
      const sample: FocusSample = {
        target: targetOf(event),
        fromKeyboard: hasVisibleFocus(element as Element),
        event,
      };
      for (const handler of [...this.focusHandlers]) handler(sample);
    });
    on('focusout', (event) => {
      if (root.contains(event.relatedTarget as Node | null)) return;
      for (const handler of [...this.focusHandlers]) handler(null);
    });
    stops.push(
      this.keyEvents.listen(root.ownerDocument, (event) => {
        if (!event) {
          this.hearKey(null);
          return;
        }
        const path = event.composedPath();
        // With the scope `element` a key belongs to the innermost flow around the focus, as a press does.
        const inside =
          untracked(this.options).keyScope === 'element'
            ? path.find((step) => flowRoots.has(step)) === root
            : path.includes(root);
        const target = inside ? this.elements.resolve(path, root) : null;
        const inInput = isTyping(path, untracked(this.options).noKeyClass);
        this.hearKey(sampler.key(event, target, inInput));
      }),
    );
    return () => {
      for (const stop of stops) stop();
    };
  }

  private admits(gesture: FlowGesture, input: PointerSample | WheelSample | TargetEvent): boolean {
    if (canvasGestures.has(gesture.name) && !this.isCanvas(input.target)) return false;
    if (!('kind' in input) || input.kind !== 'pointer') return true;
    return untracked(() => {
      const rule = decidePress(gesture.name, {
        sample: input,
        options: this.options(),
        selectionKey: this.keymap().isActive('selection')(),
        panKey: this.keymap().isActive('pan')(),
      });
      if (ngDevMode)
        this.arbiter.trace?.(`${rule.accept ? 'may' : 'may not'} ask: ${rule.id}`, gesture.name, input.pointerId);
      return rule.accept;
    });
  }

  /** Whether a target is part of the canvas. A panel, the minimap and what the application puts beside the pane are not. */
  private isCanvas(target: FlowTarget): boolean {
    const parts = partsOf(target);
    if (parts.some(({ kind }) => kind === 'panel' || kind === 'minimap')) return false;
    return target.part.kind !== 'root' || !this.ownElements.hasPane();
  }

  /** Whether a press of the right button here is the business of the pan, which reports the menu when it was no drag. */
  private isMenuOfPan(target: FlowTarget): boolean {
    const pan = untracked(this.options).panOnDrag;
    return (
      typeof pan !== 'boolean' &&
      pan.includes(rightButton) &&
      // With the key the left button pans, and no other.
      !untracked(this.keymap().isActive('pan')) &&
      (target.part.kind === 'pane' || (target.part.kind === 'root' && this.isCanvas(target))) &&
      !target.boundaries.has('nopan') &&
      this.gestures.all().some(({ name }) => name === 'pane-pan')
    );
  }

  private capture(pointerId: number): void {
    try {
      this.root?.setPointerCapture(pointerId);
    } catch {
      // The pointer is gone, or a test made it. The session still gets what reaches the flow.
    }
  }

  private release(pointerId: number): void {
    if (!this.arbiter.pressOf(pointerId)) this.pressed.delete(pointerId);
    try {
      this.root?.releasePointerCapture(pointerId);
    } catch {
      // It was not captured.
    }
  }

  /** Cancels a gesture when its element is removed. A node that is only not rendered keeps its gesture. */
  private partRemoved(element: Element, partOf: () => FlowPart): void {
    const pointers = [...this.pressed].filter(([, path]) => path.includes(element));
    if (pointers.length === 0) return;
    const part = partOf();
    const owner = ownerOf(part);
    if (owner && entityParts.has(part.kind) && untracked(() => this.exists(owner))) return;
    for (const [pointerId] of pointers) this.arbiter.drop(pointerId, aboutElement);
  }

  private exists({ kind, id }: NonNullable<FlowTarget['owner']>): boolean {
    return (kind === 'node' ? this.nodes().node(id) : this.edges().edge(id)) !== undefined;
  }
}
