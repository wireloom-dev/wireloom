import { DestroyRef, Directive, ElementRef, computed, inject, input, type Provider, type Signal } from '@angular/core';
import type { EdgeEndpoints, EdgePathResult, XYPosition } from '@wireloom/kernel';
import { EdgesState, ElementRegistry } from '../contracts';
import { EDGE_BEHAVIORS, EDGE_CONTEXT } from '../tokens';
import type { EdgeContext } from '../types';
import { injectExtensions } from '../utils/extensions';
import { FLOW_SERVICES } from '../utils/flow-services';
import { EdgeContextHost } from './edge-context';
import { edgePathOf, injectEdgePaths } from './edge-paths';

/** What everything inside the element of an edge can inject. Angular does not inherit providers. */
export const edgeProviders: Provider[] = [
  EdgeContextHost,
  { provide: EDGE_CONTEXT, useFactory: () => inject(EdgeContextHost).context },
];

/**
 * Shows an edge that is in the flow already, from an array or from `addEdges()`, on a `g` element inside
 * `wlEdgeLayer`. It needs the id and defines nothing; `wlEdge` is for an edge that the template itself defines.
 *
 * @example
 * ```html
 * @for (id of edges.ids(); track id) {
 *   <svg:g wlEdgeView [id]="id" #edge="wlEdgeView"><svg:path [attr.d]="edge.path()" /></svg:g>
 * }
 * ```
 */
@Directive({
  selector: '[wlEdgeView]',
  exportAs: 'wlEdgeView',
  host: { class: 'wl-edge' },
  providers: edgeProviders,
})
export class WlEdgeView {
  private readonly flow = inject(FLOW_SERVICES);
  private readonly edges = this.flow.get(EdgesState);
  private readonly paths = injectEdgePaths();
  private readonly host = inject(EdgeContextHost);

  /** The id. It must be unique in the flow. */
  readonly id = input.required<string>();

  // Made when somebody reads them: the kit draws an edge without them.
  private ownEndpoints: Signal<EdgeEndpoints | undefined> | undefined;
  private ownLine: Signal<EdgePathResult | undefined> | undefined;
  private ownPath: Signal<string> | undefined;
  private ownLabelPosition: Signal<XYPosition> | undefined;

  /** Where the edge starts and ends; `undefined` until both nodes are known. */
  get endpoints(): Signal<EdgeEndpoints | undefined> {
    return (this.ownEndpoints ??= computed(() => this.edges.endpoints(this.id())));
  }

  /** What the path function of the type returns. */
  private get line(): Signal<EdgePathResult | undefined> {
    return (this.ownLine ??= computed(() => {
      const endpoints = this.edges.endpoints(this.id());
      if (!endpoints) return undefined;
      const edge = this.edges.edge(this.id());
      const options = edge?.pathOptions;
      return edgePathOf(this.paths, edge?.type)(options ? { ...options, ...endpoints } : endpoints);
    }));
  }

  /** The path, from the path function of the type. Empty until both nodes are known. */
  get path(): Signal<string> {
    return (this.ownPath ??= computed(() => this.line()?.[0] ?? ''));
  }

  /** Where a label goes. */
  get labelPosition(): Signal<XYPosition> {
    return (this.ownLabelPosition ??= computed(
      () => {
        const [, x, y] = this.line() ?? ['', 0, 0];
        return { x, y };
      },
      { equal: (a, b) => a.x === b.x && a.y === b.y },
    ));
  }

  /** What the flow knows about the edge, one signal per property. `injectEdgeContext()` returns it inside the edge. */
  get context(): EdgeContext {
    return this.host.context;
  }

  constructor() {
    this.host.follow(this.id);
    const element = inject<ElementRef<Element>>(ElementRef).nativeElement;
    // Everything inside the element is the edge for a pointer, the wide invisible path too.
    inject(DestroyRef).onDestroy(
      this.flow.get(ElementRegistry).register(element, () => ({ kind: 'edge', id: this.id() })),
    );
    for (const behavior of injectExtensions(EDGE_BEHAVIORS)) behavior();
  }
}
