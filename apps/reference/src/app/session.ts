import { signal } from '@angular/core';
import type { Edge, Node } from '@wireloom/core';
import { pageFrom } from '../shared/pages';
import { Recorder } from '../shared/probe';
import { mergeSettings } from '../shared/settings';

const { page, settings } = pageFrom(location.search);

/** What the page shows, from its address. */
export { page };

/** The options now. A scenario changes them while the flow runs. */
export const current = signal(mergeSettings(page.settings, settings));

/** The arrays of the application, bound both ways. */
export const nodes = signal<Node[]>(structuredClone(page.nodes) as unknown as Node[]);
export const edges = signal<Edge[]>(structuredClone(page.edges) as unknown as Edge[]);

export const recorder = new Recorder({
  prefix: 'angular-flow',
  nodes,
  edges,
  set: (next) => {
    current.update((now) => mergeSettings(now, next));
  },
});
