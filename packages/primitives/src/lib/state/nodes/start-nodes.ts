import { DestroyRef, effect, inject } from '@angular/core';
import { FlowEvents, NodesState } from '../../contracts';
import { injectIsBrowser } from '../../utils/is-browser';
import { DefaultNodesState } from './default-nodes-state';

/** Runs when a flow starts, in its injection context. */
export function startNodes(): void {
  const nodes = inject(NodesState);
  // Another implementation does this itself.
  if (!(nodes instanceof DefaultNodesState)) return;
  inject(DestroyRef).onDestroy(() => {
    nodes.reset();
  });
  // Nothing is measured on the server, and an effect would ask for a pass.
  if (!injectIsBrowser()) return;

  const events = inject(FlowEvents);
  effect(() => {
    nodes.completions();
    if (nodes.nodesInitialized()) events.emit('nodesInitialized', undefined);
  });
  // After the templates have run: a node that is replaced is there twice for a moment.
  effect(() => {
    nodes.reportDirectives();
  });
}
