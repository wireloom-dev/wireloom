import { isPlatformBrowser } from '@angular/common';
import { DestroyRef, PLATFORM_ID, effect, inject } from '@angular/core';
import { FlowEvents, NodesState } from '../../contracts';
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
  if (!isPlatformBrowser(inject(PLATFORM_ID))) return;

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
