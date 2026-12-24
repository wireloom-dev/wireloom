import { Component, ViewEncapsulation, input } from '@angular/core';
import type { Edge, FitViewOptions, Node } from '@wireloom/kernel';
import type { NumberInput } from '../types';
import { toOptionalNumber } from '../utils/coerce';
import { provideFlowScope } from './provide-flow-scope';

/**
 * Shares one flow with everything inside: the flow itself, and components next to it that use
 * `injectFlow()` and the other inject functions. The first flow inside takes the services of the
 * provider; a second one has its own.
 *
 * @example
 * ```html
 * <wl-flow-provider>
 *   <wire-loom [(nodes)]="nodes" [(edges)]="edges" />
 *   <app-inspector />
 * </wl-flow-provider>
 * ```
 */
@Component({
  selector: 'wl-flow-provider',
  template: '<ng-content />',
  encapsulation: ViewEncapsulation.None,
  providers: [provideFlowScope({ adopt: false })],
})
export class FlowProvider<NodeType extends Node = Node, EdgeType extends Edge = Edge> {
  /** The nodes until a flow brings its own, for the server and for components rendered before it. */
  readonly initialNodes = input<NodeType[]>();

  /** The edges until a flow brings its own. */
  readonly initialEdges = input<EdgeType[]>();

  /** The width of the container until it is measured. */
  readonly initialWidth = input<number | undefined, NumberInput>(undefined, { transform: toOptionalNumber });

  /** The height of the container until it is measured. */
  readonly initialHeight = input<number | undefined, NumberInput>(undefined, { transform: toOptionalNumber });

  /** The smallest zoom until a flow sets its own. */
  readonly initialMinZoom = input<number | undefined, NumberInput>(undefined, { transform: toOptionalNumber });

  /** The largest zoom until a flow sets its own. */
  readonly initialMaxZoom = input<number | undefined, NumberInput>(undefined, { transform: toOptionalNumber });

  /** Fits the initial nodes with these options. */
  readonly initialFitViewOptions = input<FitViewOptions<NodeType>>();
}
