import {
  Injectable,
  Injector,
  computed,
  inject,
  linkedSignal,
  signal,
  type Signal,
  type WritableSignal,
} from '@angular/core';
import { Position, getMarkerId, type Edge, type EdgeEndpoints, type EdgeMarkerType } from '@wireloom/kernel';
import { EdgesState, FlowOptions } from '../contracts';
import type { EdgeContext } from '../types';
import { FLOW_SERVICES } from '../utils/flow-services';
import { lazyContext } from '../utils/lazy-context';

/** What the properties are read from. */
interface EdgeSource {
  readonly edge: Signal<Edge>;
  readonly endpoints: Signal<EdgeEndpoints>;
  readonly flowId: Signal<string>;
  readonly elementsSelectable: Signal<boolean>;
}

/** What an edge starts and ends with until both nodes are known. */
const nowhere: EdgeEndpoints = {
  sourceX: 0,
  sourceY: 0,
  targetX: 0,
  targetY: 0,
  sourcePosition: Position.Bottom,
  targetPosition: Position.Top,
};

/** The reference to a marker, as upstream writes it: `url('#…')`. */
const markerUrl = (marker: EdgeMarkerType | undefined, flowId: string): string | undefined =>
  marker ? `url('#${getMarkerId(marker, flowId)}')` : undefined;

const contextOf = /* @__PURE__ */ lazyContext<EdgeSource, EdgeContext>({
  id: ({ edge }) => edge().id,
  type: ({ edge }) => {
    const { type = '' } = edge();
    return type === '' ? 'default' : type;
  },
  source: ({ edge }) => edge().source,
  target: ({ edge }) => edge().target,
  sourceHandleId: ({ edge }) => edge().sourceHandle,
  targetHandleId: ({ edge }) => edge().targetHandle,
  data: ({ edge }) => edge().data,
  selected: ({ edge }) => edge().selected ?? false,
  animated: ({ edge }) => edge().animated ?? false,
  selectable: ({ edge, elementsSelectable }) => edge().selectable ?? elementsSelectable(),
  deletable: ({ edge }) => edge().deletable ?? true,
  sourceX: ({ endpoints }) => endpoints().sourceX,
  sourceY: ({ endpoints }) => endpoints().sourceY,
  targetX: ({ endpoints }) => endpoints().targetX,
  targetY: ({ endpoints }) => endpoints().targetY,
  sourcePosition: ({ endpoints }) => endpoints().sourcePosition,
  targetPosition: ({ endpoints }) => endpoints().targetPosition,
  label: ({ edge }) => edge().label,
  labelStyle: ({ edge }) => edge().labelStyle,
  labelShowBg: ({ edge }) => edge().labelShowBg,
  labelBgStyle: ({ edge }) => edge().labelBgStyle,
  labelBgPadding: ({ edge }) => edge().labelBgPadding,
  labelBgBorderRadius: ({ edge }) => edge().labelBgBorderRadius,
  style: ({ edge }) => edge().style,
  markerStart: ({ edge, flowId }) => markerUrl(edge().markerStart, flowId()),
  markerEnd: ({ edge, flowId }) => markerUrl(edge().markerEnd, flowId()),
  pathOptions: ({ edge }) => edge().pathOptions,
  interactionWidth: ({ edge }) => edge().interactionWidth,
  endpoints: ({ endpoints }) => endpoints(),
});

/**
 * The context of an edge. Each property is made when it is first read. After the edge is gone the
 * signals keep their last values, because a view that ends may read them once more.
 *
 * @param id - the edge
 * @param services - the edges and the options of the flow
 */
export function createEdgeContext(
  id: Signal<string>,
  services: { readonly edges: EdgesState; readonly options: FlowOptions },
): EdgeContext {
  const { edges, options } = services;
  const edge = linkedSignal<Edge | undefined, Edge>({
    source: () => edges.edge(id()),
    computation: (now, last) => now ?? last?.value ?? { id: id(), source: '', target: '' },
  });
  const endpoints = linkedSignal<EdgeEndpoints | undefined, EdgeEndpoints>({
    source: () => edges.endpoints(id()),
    computation: (now, last) => now ?? last?.value ?? nowhere,
  });
  return contextOf({
    edge,
    endpoints,
    flowId: options.get('id'),
    elementsSelectable: options.get('elementsSelectable'),
  });
}

/**
 * Makes the context of the edge on an element. It is a service of its own, so code that runs while
 * `wlEdge` is created, such as `provideEdgeBehavior()`, can inject the context already.
 */
@Injectable()
export class EdgeContextHost {
  private readonly injector = inject(Injector);
  private id: Signal<string> | undefined;
  /** The same for who has asked before the edge had its id. Most edges are drawn without their context. */
  private source: WritableSignal<Signal<string> | undefined> | undefined;
  private made: EdgeContext | undefined;

  /** The context. Its signals can be read as soon as the edge has its id. */
  get context(): EdgeContext {
    return (this.made ??= this.make());
  }

  /** Searches the flow only now, because most edges are drawn without their context. */
  private make(): EdgeContext {
    const flow = this.injector.get(FLOW_SERVICES);
    const source = (this.source = signal(this.id));
    return createEdgeContext(
      computed(() => source()?.() ?? ''),
      { edges: flow.get(EdgesState), options: flow.get(FlowOptions) },
    );
  }

  /**
   * Names the edge.
   *
   * @param id - the input of `wlEdge`
   */
  follow(id: Signal<string>): void {
    this.id = id;
    this.source?.set(id);
  }
}
