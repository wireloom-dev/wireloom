import { isPlatformBrowser } from '@angular/common';
import { DOCUMENT, DestroyRef, PLATFORM_ID, inject } from '@angular/core';
import { injectFlowRuntime } from '@wireloom/primitives';
import { NodeAnimators } from './animations';
import { NodeAnimator, type NodeAnimation } from './node-animation';

/**
 * Moves the nodes of the flow the caller is inside over time.
 *
 * It works wherever `injectFlow()` does. All callers of one flow share the animation. When the last of them is
 * destroyed, nodes that are still on their way are put at their targets.
 *
 * @throws when there is no flow around the caller, with the message of error 001
 *
 * @example
 * ```ts
 * const animation = injectNodeAnimation();
 * const arrived = await animation.animateNodes([{ id: 'a', position: { x: 200, y: 80 } }], { duration: 400 });
 * ```
 */
export function injectNodeAnimation(): NodeAnimation {
  const runtime = injectFlowRuntime();
  const view = inject(DOCUMENT).defaultView;
  const inBrowser = isPlatformBrowser(inject(PLATFORM_ID));
  const { value, release } = inject(NodeAnimators).take(
    runtime.commands,
    () => new NodeAnimator(runtime, view, inBrowser),
  );
  inject(DestroyRef).onDestroy(release);
  return value;
}
