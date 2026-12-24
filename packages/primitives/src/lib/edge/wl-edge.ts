import { Directive, computed, inject, input, model, type Signal } from '@angular/core';
import type { Edge, EdgeEndpoints, XYPosition } from '@wireloom/kernel';
import { DirectiveSources, EdgesState } from '../contracts';
import { EDGE_CONTEXT, ENTITY_ORIGIN } from '../tokens';
import type { BooleanInput, EdgeContext, NumberInput } from '../types';
import { toOptionalBoolean, toOptionalNumber } from '../utils/coerce';
import { createEdgeContext } from './edge-context';

/**
 * One edge, on a `g` element inside `wlEdgeLayer`. The template draws it from `path()`.
 *
 * @example
 * ```html
 * <svg:g wlEdge [id]="link.id" [source]="link.from" [target]="link.to" #edge="wlEdge">
 *   <svg:path [attr.d]="edge.path()" />
 * </svg:g>
 * ```
 */
@Directive({
  selector: '[wlEdge]',
  exportAs: 'wlEdge',
  host: { class: 'wl-edge' },
  providers: [{ provide: EDGE_CONTEXT, useFactory: () => inject(WlEdge).context }],
})
export class WlEdge {
  private readonly edges = inject(EdgesState);

  /** The id. It must be unique in the flow. */
  readonly id = input.required<string>();

  /** The node the edge starts at. */
  readonly source = input<string>();

  /** The node the edge ends at. */
  readonly target = input<string>();

  /** Whether the edge is selected. A click writes it back. */
  readonly selected = model(false);

  /** The type: the name of a path function, of a template or of a component. */
  readonly type = input<Edge['type']>();

  /** The data of the application. */
  readonly data = input<Edge['data']>();

  /** The handle the edge starts at. */
  readonly sourceHandle = input<Edge['sourceHandle']>();

  /** The handle the edge ends at. */
  readonly targetHandle = input<Edge['targetHandle']>();

  /** Whether the edge is hidden. */
  readonly hidden = input<boolean | undefined, BooleanInput>(undefined, { transform: toOptionalBoolean });

  /** Whether the edge moves. */
  readonly animated = input<boolean | undefined, BooleanInput>(undefined, { transform: toOptionalBoolean });

  /** Whether the edge can be selected. The option `elementsSelectable` by default. */
  readonly selectable = input<boolean | undefined, BooleanInput>(undefined, { transform: toOptionalBoolean });

  /** Whether the user can delete the edge. `true` by default. */
  readonly deletable = input<boolean | undefined, BooleanInput>(undefined, { transform: toOptionalBoolean });

  /** Whether the edge can be focused. The option `edgesFocusable` by default. */
  readonly focusable = input<boolean | undefined, BooleanInput>(undefined, { transform: toOptionalBoolean });

  /** Which ends can be moved to another handle. The option `edgesReconnectable` by default. */
  readonly reconnectable = input<Edge['reconnectable']>();

  /** The stacking order. */
  readonly zIndex = input<number | undefined, NumberInput>(undefined, { transform: toOptionalNumber });

  /** The width of the area that reacts to a pointer. */
  readonly interactionWidth = input<number | undefined, NumberInput>(undefined, { transform: toOptionalNumber });

  /** The marker at the start. */
  readonly markerStart = input<Edge['markerStart']>();

  /** The marker at the end. */
  readonly markerEnd = input<Edge['markerEnd']>();

  /** Options of the path function. */
  readonly pathOptions = input<Edge['pathOptions']>();

  /** The label for assistive technology. */
  readonly ariaLabel = input<Edge['ariaLabel']>();

  /** The role for assistive technology. */
  readonly ariaRole = input<Edge['ariaRole']>();

  /** Where the edge starts and ends; `undefined` until both nodes are known. */
  readonly endpoints: Signal<EdgeEndpoints | undefined> = computed(() => this.edges.endpoints(this.id()));

  /** The path, from the path function of the type. Empty until both nodes are known. */
  readonly path: Signal<string> = computed(() => '');

  /** Where a label goes. */
  readonly labelPosition: Signal<XYPosition> = computed(() => ({ x: 0, y: 0 }));

  private ownContext: EdgeContext | undefined;

  /** What the flow knows about the edge, one signal per property. `injectEdgeContext()` returns it inside the edge. */
  get context(): EdgeContext {
    return (this.ownContext ??= createEdgeContext(this.id));
  }

  constructor() {
    if (inject(ENTITY_ORIGIN) === 'directive') inject(DirectiveSources).defineEdge(this);
  }
}
