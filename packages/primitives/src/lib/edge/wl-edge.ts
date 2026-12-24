import { Directive, inject, input, model } from '@angular/core';
import type { Edge } from '@wireloom/kernel';
import { DirectiveSources } from '../contracts';
import type { BooleanInput, NumberInput } from '../types';
import { toOptionalBoolean, toOptionalNumber } from '../utils/coerce';
import { WlEdgeView, edgeProviders } from './wl-edge-view';

/**
 * One edge, on a `g` element inside `wlEdgeLayer`. The inputs define it, and the template draws it from `path()`.
 * For an edge that is in the flow already use `wlEdgeView`.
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
  providers: [{ provide: WlEdgeView, useExisting: WlEdge }, ...edgeProviders],
})
export class WlEdge extends WlEdgeView {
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

  constructor() {
    super();
    inject(DirectiveSources).defineEdge(this);
  }
}
