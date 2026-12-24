import { computed, inject } from '@angular/core';
import { injectFlowRuntime } from '@wireloom/primitives';
import type { FlowGrouping } from './flow-grouping';
import { Groupings } from './groupings';

/**
 * The groups of the flow the caller is inside. It works wherever `injectFlow()` does: in the component of a node, in a
 * panel, beside the flow in `<wl-flow-provider>`, and in the component that has the flow in its template with
 * `provideFlow()`.
 *
 * As long as the flow has no `wlGrouping`, nothing can be grouped.
 *
 * @throws when there is no flow around the caller, with the message of error 001
 *
 * @example
 * ```ts
 * @Component({
 *   selector: 'app-group-node',
 *   template: `<button type="button" (click)="grouping.toggle(id())">
 *     {{ grouping.isCollapsed(id()) ? 'Open' : 'Close' }}
 *   </button>`,
 * })
 * class GroupNode {
 *   readonly id = input.required<string>();
 *   protected readonly grouping = injectGrouping();
 * }
 * ```
 */
export function injectGrouping(): FlowGrouping {
  const grouping = inject(Groupings).of(injectFlowRuntime().commands);
  return {
    canCreate: computed(() => grouping()?.canCreate() ?? false),
    canDissolve: computed(() => grouping()?.canDissolve() ?? false),
    canCollapse: computed(() => grouping()?.canCollapse() ?? false),
    canExpand: computed(() => grouping()?.canExpand() ?? false),
    create: (options) => grouping()?.create(options) ?? null,
    dissolve: async (options) => (await grouping()?.dissolve(options)) ?? [],
    collapse: (options) => grouping()?.collapse(options) ?? [],
    expand: (options) => grouping()?.expand(options) ?? [],
    toggle: (id) => {
      grouping()?.toggle(id);
    },
    isCollapsed: (id) => grouping()?.isCollapsed(id) ?? false,
  };
}
