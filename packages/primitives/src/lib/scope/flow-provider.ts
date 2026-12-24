import { Component, DestroyRef, ViewEncapsulation, inject, input, signal, type OnInit } from '@angular/core';
import type { Edge, FitViewOptions, Node } from '@wireloom/kernel';
import { EdgesState, FlowOptions, NodesState } from '../contracts';
import type { ArrayBinding, ArraySource, NumberInput } from '../types';
import { toOptionalNumber } from '../utils/coerce';
import { noop } from '../utils/noop';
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
export class FlowProvider<NodeType extends Node = Node, EdgeType extends Edge = Edge> implements OnInit {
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

  private readonly nodes = inject(NodesState);
  private readonly edges = inject(EdgesState);
  private readonly destroyRef = inject(DestroyRef);

  constructor() {
    // Connected before the flow inside connects its inputs, so those win.
    const end = inject(FlowOptions).connect({
      width: this.initialWidth,
      height: this.initialHeight,
      minZoom: this.initialMinZoom,
      maxZoom: this.initialMaxZoom,
      fitView: () => (this.initialFitViewOptions() ? true : undefined),
      fitViewOptions: () => this.initialFitViewOptions(),
    });
    this.destroyRef.onDestroy(end);
  }

  /** Fills the flow with the initial elements, before the arrays of a flow inside arrive. */
  ngOnInit(): void {
    if (this.initialNodes()) this.seed(this.nodes.connectArray(initialOnly(this.initialNodes)));
    if (this.initialEdges()) this.seed(this.edges.connectArray(initialOnly(this.initialEdges)));
  }

  private seed(binding: ArrayBinding): void {
    binding.sync();
    this.destroyRef.onDestroy(() => {
      binding.destroy();
    });
  }
}

/** An array that is read once and never written back. */
function initialOnly<Element>(initial: ArraySource<Element>['initial']): ArraySource<Element> {
  return { value: signal(undefined).asReadonly(), initial, write: noop };
}
