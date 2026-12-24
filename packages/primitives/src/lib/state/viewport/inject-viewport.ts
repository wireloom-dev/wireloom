import { DestroyRef, inject, type Signal } from '@angular/core';
import type { Viewport } from '@wireloom/kernel';
import { FlowEvents, ViewportState } from '../../contracts';
import { injectInFlow } from '../../utils/inject-in-flow';

/** Handlers of {@link injectOnViewportChange}. */
export interface ViewportChangeHandlers {
  /** The viewport starts to move. */
  readonly onStart?: (viewport: Viewport) => void;
  /** The viewport moves. */
  readonly onChange?: (viewport: Viewport) => void;
  /** The viewport has moved. */
  readonly onEnd?: (viewport: Viewport) => void;
}

/** The viewport of the flow the caller is inside. */
export function injectViewport(): Signal<Viewport> {
  return injectInFlow(ViewportState).viewport;
}

/** Whether the viewport is ready: the container has a size and the first fit is done. */
export function injectViewportInitialized(): Signal<boolean> {
  return injectInFlow(ViewportState).initialized;
}

/**
 * Hears when the viewport moves. It ends with the caller.
 *
 * @param handlers - what to call
 */
export function injectOnViewportChange(handlers: ViewportChangeHandlers): void {
  const events = injectInFlow(FlowEvents);
  const destroyRef = inject(DestroyRef);
  const { onStart, onChange, onEnd } = handlers;
  if (onStart)
    destroyRef.onDestroy(
      events.on('moveStart', ({ viewport }) => {
        onStart(viewport);
      }),
    );
  if (onChange)
    destroyRef.onDestroy(
      events.on('move', ({ viewport }) => {
        onChange(viewport);
      }),
    );
  if (onEnd)
    destroyRef.onDestroy(
      events.on('moveEnd', ({ viewport }) => {
        onEnd(viewport);
      }),
    );
}
