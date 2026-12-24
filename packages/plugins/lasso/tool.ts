import { DestroyRef, effect, inject, untracked } from '@angular/core';
import {
  gesturePriorities,
  injectFlowRuntime,
  type FlowGesture,
  type GestureClaim,
  type GestureContext,
  type GestureSession,
  type PointerSample,
} from '@wireloom/primitives';

/** What a drawing gesture may run beside: the wheel moves the canvas under the line. */
export const alongside: readonly string[] = ['wheel-zoom', 'wheel-pan'];

/**
 * Whom a drawing gesture gives its pointer to: the pinch, and the helper that ends it when a second pointer
 * comes down.
 */
export const yieldsTo = (name: string): readonly string[] => ['pinch', `${name}-abort`];

const nothing: GestureSession = { move: () => undefined, end: () => undefined, cancel: () => undefined };

/**
 * A second pointer ends a drawing. The pinch does that where it may zoom; this does it everywhere else. It has a
 * name of its own, so no rule of a built-in gesture keeps a second finger from it. It takes the pointer of the
 * drawing and does nothing with either.
 */
const abortOf = (name: string): FlowGesture => ({
  name: `${name}-abort`,
  priority: gesturePriorities.pinch - 1,
  recognize({ pointerId }: PointerSample, { running }: GestureContext): GestureClaim | null {
    const drawing = running.find((gesture) => gesture.name === name);
    if (!drawing || drawing.pointers.includes(pointerId)) return null;
    return { adopt: drawing.pointers, start: () => nothing };
  },
});

/**
 * Registers a gesture of the flow around the caller for as long as `gesture` returns one, with what ends a
 * drawing early: Escape and a second pointer. Taking the gesture away cancels what it draws.
 *
 * @param gesture - reads the signals that switch the tool; it returns the same object until they change
 */
export function registerTool(gesture: () => FlowGesture | null): void {
  const runtime = injectFlowRuntime();
  let end: () => void = () => undefined;
  let again: () => void = () => undefined;
  let name: string | undefined;
  const register = (tool: FlowGesture | null): void => {
    end();
    name = tool?.name;
    again = () => undefined;
    end = () => undefined;
    if (!tool) return;
    const removeAbort = runtime.input.addGesture(abortOf(tool.name));
    let remove = runtime.input.addGesture(tool);
    end = () => {
      remove();
      removeAbort();
    };
    // The pipeline cancels what a gesture does when it is taken out, and has no other word for that.
    again = () => {
      remove();
      remove = runtime.input.addGesture(tool);
    };
  };
  // Only a drawing that has begun: without it, the press would go to whatever else waits for it, such as the pan.
  const stopKeys = runtime.input.onKey((sample) => {
    if (sample?.down && sample.key === 'Escape' && name && untracked(runtime.interaction.active).includes(name))
      again();
  });
  effect(() => {
    const tool = gesture();
    untracked(() => {
      register(tool);
    });
  });
  inject(DestroyRef).onDestroy(() => {
    stopKeys();
    register(null);
  });
}
