/** The one listener set of a flow. */
import { Injectable, inject } from '@angular/core';
import type { FlowModel } from '../flow/model';
import { Arbiter } from './arbiter';
import { listenKeys } from './keys';
import { Registry } from './registry';
import type { InputPipeline, Modifiers, PointerSample, Point, Target } from './types';

/** Native events already handled by an inner flow. */
const handled = new WeakSet<Event>();

const modifiers = (e: MouseEvent | KeyboardEvent): Modifiers => ({
  shift: e.shiftKey,
  ctrl: e.ctrlKey,
  meta: e.metaKey,
  alt: e.altKey,
});

@Injectable()
export class Pipeline implements InputPipeline {
  private readonly registry = inject(Registry);
  private flow!: FlowModel;
  private arbiter!: Arbiter;

  connect(flow: FlowModel, arbiter: Arbiter): this {
    this.flow = flow;
    this.arbiter = arbiter;
    return this;
  }

  attach(root: HTMLElement): () => void {
    const { flow, arbiter, registry } = this;
    const document = root.ownerDocument;
    const removers: (() => void)[] = [];
    const listen = (type: string, handler: (event: Event) => void, options?: AddEventListenerOptions) => {
      // Only in the bubble phase does the inner flow of two nested ones see an event first.
      const wrapped = (event: Event) => {
        if (!options?.capture) {
          if (handled.has(event)) return;
          handled.add(event);
        }
        handler(event);
      };
      root.addEventListener(type, wrapped, options);
      removers.push(() => root.removeEventListener(type, wrapped, options));
    };

    const measure = () => {
      const rect = root.getBoundingClientRect();
      // A CSS scale on an ancestor changes the rect but not the layout size.
      return {
        left: rect.left,
        top: rect.top,
        scaleX: root.offsetWidth ? rect.width / root.offsetWidth : 1,
        scaleY: root.offsetHeight ? rect.height / root.offsetHeight : 1,
      };
    };
    // Read once per gesture: after a style write, reading layout costs a recalculation of every node.
    let bounds = measure();
    const locate = (e: MouseEvent, at = bounds): Point => ({
      x: (e.clientX - at.left) / at.scaleX,
      y: (e.clientY - at.top) / at.scaleY,
    });
    const resolve = (e: Event): Target => registry.resolve(e.composedPath(), root);
    const sample = (type: PointerSample['type'], e: PointerEvent): PointerSample => {
      const container = locate(e);
      let target: Target | undefined;
      return {
        type,
        pointerId: e.pointerId,
        pointerType: e.pointerType as PointerSample['pointerType'],
        button: e.button,
        buttons: e.buttons,
        isPrimary: e.isPrimary,
        modifiers: modifiers(e),
        time: e.timeStamp,
        client: { x: e.clientX, y: e.clientY },
        container,
        flow: flow.toFlow(container),
        // Resolved when read: a move does not pay for it unless a session asks.
        get target() {
          return (target ??= resolve(e));
        },
        preventDefault: () => e.preventDefault(),
      };
    };

    listen('pointerdown', (e) => {
      bounds = measure();
      const down = sample('down', e as PointerEvent);
      void down.target; // the path is only available during dispatch
      arbiter.pointer(down);
    });
    listen('pointermove', (e) => {
      const event = e as PointerEvent;
      // A release outside the root before capture is never reported.
      if (event.pointerType === 'mouse' && event.buttons === 0) arbiter.cancel(event.pointerId);
      else arbiter.pointer(sample('move', event));
    });
    listen('pointerup', (e) => arbiter.pointer(sample('up', e as PointerEvent)));
    listen('pointercancel', (e) => arbiter.pointer(sample('cancel', e as PointerEvent)));
    // Capture that the browser takes away. The implicit touch capture of a child also bubbles here.
    listen('lostpointercapture', (e) => {
      if (e.target === root) arbiter.cancel((e as PointerEvent).pointerId);
    });
    // A quick flick can leave the root before the threshold is crossed.
    listen('pointerleave', (e) => {
      const id = (e as PointerEvent).pointerId;
      if (arbiter.isPending(id) && (e as PointerEvent).buttons) capture(id);
    });
    listen(
      'wheel',
      (e) => {
        const wheel = e as WheelEvent;
        arbiter.wheel({
          deltaX: wheel.deltaX,
          deltaY: wheel.deltaY,
          deltaMode: wheel.deltaMode,
          modifiers: modifiers(wheel),
          container: locate(wheel, measure()),
          target: resolve(wheel),
          preventDefault: () => wheel.preventDefault(),
        });
      },
      { passive: false },
    );
    listen(
      'click',
      (e) => {
        // `detail` is 0 for a click made with the keyboard.
        if ((e as MouseEvent).detail !== 0 && arbiter.takeClickSuppression()) {
          e.preventDefault();
          e.stopPropagation();
        }
      },
      { capture: true },
    );
    listen('dblclick', () => undefined);
    listen('contextmenu', (e) => {
      const pan = flow.options().panOnDrag;
      if (Array.isArray(pan) && pan.includes(2) && !resolve(e).boundaries.has('nopan')) e.preventDefault();
    });

    const capture = (pointerId: number) => {
      // Throws for a pointer that is already gone, and for synthetic ids.
      try {
        root.setPointerCapture(pointerId);
      } catch {
        /* the session still receives the events that reach the root */
      }
    };
    arbiter.onStart = capture;

    removers.push(
      listenKeys(document, (event) => {
        if (!event) return flow.releaseKeys();
        const path = event.composedPath();
        const inside = path.includes(root);
        if (flow.options().keyScope === 'element' && !inside) return;
        const target = inside ? resolve(event) : null;
        const first = path[0] as Element | undefined;
        const inInput =
          !!first &&
          first.nodeType === 1 &&
          (['INPUT', 'SELECT', 'TEXTAREA'].includes(first.tagName) ||
            first.hasAttribute('contenteditable') ||
            !!target?.boundaries.has('nokey') ||
            !!first.closest('.nokey'));
        flow.key({
          type: event.type === 'keydown' ? 'down' : 'up',
          key: event.key,
          code: event.code,
          modifiers: modifiers(event),
          repeat: event.repeat,
          inInput,
          target,
          preventDefault: () => event.preventDefault(),
        });
      }),
    );

    return () => {
      arbiter.cancelAll();
      removers.splice(0).forEach((remove) => remove());
    };
  }
}
