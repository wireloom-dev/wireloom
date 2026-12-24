import { signal } from '@angular/core';
import type { Edge, Node } from '@wireloom/core';
import type { Methods } from '../shared/calls';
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

/** The flow instance, from when the flow is there. */
export const instance = signal<Methods | null>(null);

export const recorder = new Recorder({
  prefix: 'angular-flow',
  nodes,
  edges,
  set: (next) => {
    current.update((now) => mergeSettings(now, next));
  },
  methods: () => {
    const methods = instance();
    if (!methods) throw new Error('The flow has not started.');
    return methods;
  },
});
