import { computed, effect, signal, untracked, type Signal } from '@angular/core';
import type { XYPosition } from '@wireloom/kernel';
import { injectFlowEvent, injectFlowRuntime, type FlowPartKind, type Unregister } from '@wireloom/primitives';
import type { CollabAwareness } from './awareness';
import type { CollabUser } from './flow-collab';
import { awarenessField, maxSelected, shorten, type Presence } from './participants';

/** So many milliseconds are between two messages at least. A pointer can move a thousand times in a second. */
const pause = 50;

/**
 * Tells the others where the pointer is, what is selected and what is visible here.
 *
 * Call it in the injection context of the flow.
 *
 * @param awareness - where to say it, `undefined` to say nothing
 * @param user - who is here
 */
export function sendPresence(
  awareness: Signal<CollabAwareness | undefined>,
  user: Signal<CollabUser | undefined>,
): Unregister {
  const { clock, connection, input, selection, viewport } = injectFlowRuntime();
  const pointer = signal<XYPosition | null>(null);
  const follow = ({ clientX: x, clientY: y }: MouseEvent): void => {
    // Nobody looks, so nothing is computed.
    if (untracked(awareness)) pointer.set(viewport.screenToFlowPosition({ x, y }, { snapToGrid: false }));
  };
  const parts: readonly FlowPartKind[] = ['pane', 'node', 'edge', 'nodes-selection'];
  const stops = parts.flatMap((part) => [
    input.onTarget(part, 'leave', () => {
      pointer.set(null);
    }),
    // After the `leave` of the part the pointer comes from.
    input.onTarget(part, 'move', ({ event }) => {
      follow(event);
    }),
  ]);
  // A gesture has the pointer for itself.
  injectFlowEvent('nodeDrag', ({ event }) => {
    follow(event);
  });
  injectFlowEvent('selectionDrag', ({ event }) => {
    follow(event);
  });
  const cursor = computed(() => {
    const { inProgress, to } = connection.connection();
    return inProgress ? { x: to.x, y: to.y } : pointer();
  });
  const presence = computed((): Presence => {
    const { name = '', color } = user() ?? {};
    return {
      name: shorten(name),
      ...(color !== undefined && { color }),
      cursor: cursor(),
      nodes: selection.nodeIds().slice(0, maxSelected),
      edges: selection.edgeIds().slice(0, maxSelected),
      viewport: { ...viewport.viewport(), ...viewport.size() },
    };
  });

  let isWaiting = false;
  let isDue = false;
  let cancel: Unregister | undefined;
  const send = (): void => {
    const target = untracked(awareness);
    if (!target) return;
    isDue = isWaiting;
    if (isWaiting) return;
    isWaiting = true;
    cancel = clock.timeout(() => {
      isWaiting = false;
      if (isDue) send();
    }, pause);
    target.setLocalStateField(awarenessField, untracked(presence));
  };
  effect((onCleanup) => {
    const target = awareness();
    if (!target) return;
    onCleanup(() => {
      cancel?.();
      isWaiting = isDue = false;
      // The connection may be there for something else, so only the flow says goodbye.
      if (target.getLocalState()) target.setLocalStateField(awarenessField, null);
    });
  });
  effect(() => {
    presence();
    if (awareness()) untracked(send);
  });
  return () => {
    for (const stop of stops) stop();
  };
}
