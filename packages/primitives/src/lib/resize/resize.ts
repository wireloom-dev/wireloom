import { inject, untracked } from '@angular/core';
import { resizeSession, type ResizeEffect, type ResizeState } from '@wireloom/kernel';
import { FlowClock, FlowEvents, FlowTransactions, NodesState, ViewportState } from '../contracts';
import { RESIZE_MODIFIERS } from '../tokens';
import {
  gesturePriorities,
  type FlowGesture,
  type GestureClaim,
  type GestureSession,
  type PointerSample,
} from '../types';
import { injectModifiers } from '../utils/extensions';
import { injectOptionReader } from '../utils/option-reader';
import { controlOf } from './control-part';
import type { WlResizeControl } from './wl-resize-control';

type Step = NonNullable<ReturnType<typeof resizeSession.start>>;
type Context = Parameters<typeof resizeSession.start>[1];

/**
 * Dragging a resize control resizes its node, as one live transaction. One gesture serves every control of
 * the flow; the kernel decides what a sample means.
 */
export class Resize implements FlowGesture {
  readonly name = 'resize';
  readonly priority = gesturePriorities.resize;
  readonly alongside = ['wheel-zoom', 'wheel-pan'];

  private readonly nodes = inject(NodesState);
  private readonly viewport = inject(ViewportState);
  private readonly transactions = inject(FlowTransactions);
  private readonly events = inject(FlowEvents);
  private readonly clock = inject(FlowClock);
  private readonly options = injectOptionReader('snapToGrid', 'snapGrid', 'nodeOrigin');
  private readonly modifiers = injectModifiers(RESIZE_MODIFIERS);

  recognize(down: PointerSample): GestureClaim | null {
    const { part } = down.target;
    const control = controlOf(part);
    if (!control || part.kind !== 'resize-control') return null;
    const input = { sample: down, nodeId: part.nodeId, control: untracked(control.controlPosition) };
    const pressed = resizeSession.start(input, this.contextOf(control, down));
    if (!pressed) return null;
    // A press without a movement is a whole resize for the outputs, and a click for the node, as upstream.
    // So the pointer is captured with the first movement: a capture would take the click away.
    return {
      threshold: { distance: 0 },
      start: () => this.run(control, pressed),
      click: (sample) => {
        this.run(control, pressed).end(sample);
      },
    };
  }

  private run(control: WlResizeControl, pressed: Step): GestureSession {
    const transaction = this.transactions.begin({ origin: 'user', label: 'resize', gesture: this.name });
    let state: ResizeState = pressed.state;
    let viewport = untracked(this.viewport.viewport);
    let resized = false;

    const apply = (step: Step): void => {
      state = step.state;
      for (const effect of step.effects) {
        if (effect.type === 'event') {
          report(control, effect);
          continue;
        }
        // The end of a resize that changed nothing is no change either, or it would be a step to undo.
        resized ||= effect.live;
        if (resized) transaction.update({ nodeChanges: effect.nodeChanges });
      }
    };
    const tick = (): void => {
      const { x, y } = viewport;
      viewport = untracked(this.viewport.viewport);
      const viewportDelta = { x: viewport.x - x, y: viewport.y - y };
      apply(resizeSession.tick(state, { time: this.clock.now(), viewportDelta }, this.contextOf(control)));
    };
    // The wheel can turn during a resize. Its first turn may be a start alone.
    const stops = [this.events.on('moveStart', tick), this.events.on('move', tick)];
    const stop = (): void => {
      for (const end of stops) end();
    };

    apply(pressed);
    return {
      move: (sample) => {
        apply(resizeSession.move(state, sample, this.contextOf(control, sample)));
      },
      end: (sample) => {
        stop();
        apply(resizeSession.end(state, sample, this.contextOf(control, sample)));
        transaction.commit();
      },
      // The transaction knows what it has changed, so the changes of the session's own `cancel` are not needed.
      cancel: () => {
        stop();
        transaction.rollback();
      },
    };
  }

  private contextOf(control: WlResizeControl, sample?: PointerSample): Context {
    return untracked(() => {
      const shouldResize = control.shouldResize();
      return {
        viewport: this.viewport.viewport(),
        geometry: { nodes: this.nodes.lookup(), children: (id) => this.nodes.children(id) },
        options: {
          minWidth: control.minWidth(),
          minHeight: control.minHeight(),
          maxWidth: control.maxWidth(),
          maxHeight: control.maxHeight(),
          keepAspectRatio: control.keepAspectRatio(),
          resizeDirection: control.resizeDirection(),
          shouldResize: shouldResize && sample && ((params) => shouldResize(sample.event, params)),
          ...this.options(),
          modifiers: this.modifiers,
        },
      };
    });
  }
}

/** Tells the outputs of the control. */
function report(control: WlResizeControl, effect: Extract<ResizeEffect, { type: 'event' }>): void {
  // The session hands back the sample it was given.
  const { event } = effect.sample as PointerSample;
  if (effect.name === 'resize') control.resize.emit({ event, params: effect.detail });
  else control[effect.name].emit({ event, params: effect.detail });
}
