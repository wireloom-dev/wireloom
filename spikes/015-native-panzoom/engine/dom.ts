/** Native listeners for one pane. In the library this is the input pipeline (WP-016 / WP-103). */
import type { GateTarget } from '../math/gate';
import type { Point } from '../math/viewport';
import type { PanZoom, Touch } from './panzoom';

/** Parts registered by the elements themselves; the DOM is only walked, never queried by class. */
export type Parts = WeakMap<EventTarget, Partial<GateTarget>>;

export function attach(element: HTMLElement, panZoom: PanZoom, parts: Parts = new WeakMap()): () => void {
  const view = element.ownerDocument.defaultView ?? window;
  const abort = new AbortController();
  const { signal } = abort;
  const active = { signal, passive: false };

  const point = (e: { clientX: number; clientY: number }): Point => {
    const rect = element.getBoundingClientRect();
    return [e.clientX - rect.left - element.clientLeft, e.clientY - rect.top - element.clientTop];
  };
  const touches = (list: TouchList): Touch[] => Array.from(list, (t) => ({ id: t.identifier, point: point(t) }));
  const target = (e: Event): GateTarget => {
    let found: GateTarget = { noPan: false, noWheel: false, nodeLike: false };
    for (let node = e.target as Node | null; node && node !== element; node = node.parentNode) {
      const part = parts.get(node);
      if (part) {
        found = {
          noPan: found.noPan || !!part.noPan,
          noWheel: found.noWheel || !!part.noWheel,
          nodeLike: found.nodeLike || !!part.nodeLike,
        };
      }
    }
    return found;
  };

  element.addEventListener(
    'wheel',
    (e) => {
      const { deltaX, deltaY, deltaMode, ctrlKey, shiftKey } = e;
      const sample = { deltaX, deltaY, deltaMode, ctrlKey, shiftKey, point: point(e) };
      if (panZoom.wheel(sample, target(e)) !== 'ignore') e.preventDefault();
    },
    active,
  );

  element.addEventListener(
    'mousedown',
    (e) => {
      const sample = { point: point(e), button: e.button, ctrlKey: e.ctrlKey };
      if (panZoom.mouseDown(sample, target(e)) !== 'accept') return;
      // No text selection or middle-button auto-scroll while dragging.
      e.preventDefault();
      const drag = new AbortController();
      const options = { capture: true, signal: AbortSignal.any([signal, drag.signal]) };
      view.addEventListener('mousemove', (move) => panZoom.mouseMove(point(move)), options);
      view.addEventListener(
        'mouseup',
        () => {
          drag.abort();
          panZoom.mouseUp();
        },
        options,
      );
    },
    { signal },
  );

  element.addEventListener(
    'dblclick',
    (e) => {
      if (panZoom.doubleClick(point(e), e.shiftKey, target(e)) === 'accept') e.preventDefault();
    },
    { signal },
  );

  element.addEventListener(
    'touchstart',
    (e) => {
      const verdict = panZoom.touchStart(touches(e.touches), e.changedTouches.length, target(e));
      if (verdict === 'prevent') e.preventDefault();
    },
    active,
  );
  element.addEventListener(
    'touchmove',
    (e) => {
      e.preventDefault();
      panZoom.touchMove(touches(e.changedTouches));
    },
    active,
  );
  const end = (e: TouchEvent) => panZoom.touchEnd(touches(e.changedTouches), target(e));
  element.addEventListener('touchend', end, { signal });
  element.addEventListener('touchcancel', end, { signal });

  return () => abort.abort();
}
