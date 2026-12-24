import { inject } from '@angular/core';
import { defaults } from '@wireloom/kernel';
import {
  EdgesState,
  FitViewController,
  FlowCommands,
  FlowDeletion,
  FlowOptions,
  FlowTransactions,
  NodeIntersections,
  NodesState,
  SelectionState,
  ViewportState,
} from '../contracts';
import type { WireloomInstance } from '../types';

/** Methods of a service that work on their own, also after `const { fitView } = injectFlow()`. */
function methodsOf<Service extends object, Name extends keyof Service>(
  service: Service,
  ...names: readonly Name[]
): Pick<Service, Name> {
  const methods = service as Record<Name, (...args: unknown[]) => unknown>;
  return Object.fromEntries(names.map((name) => [name, (...args: unknown[]) => methods[name](...args)])) as Pick<
    Service,
    Name
  >;
}

/** Assembles the flow instance from the contracts, in the injection context of the flow. */
export function createInstance(): WireloomInstance {
  const nodes = inject(NodesState);
  const edges = inject(EdgesState);
  const viewport = inject(ViewportState);
  const selection = inject(SelectionState);
  const commands = inject(FlowCommands);
  const getViewport = () => ({ ...viewport.viewport() });

  return {
    id: inject(FlowOptions).get('id'),
    viewportInitialized: viewport.initialized,
    commands,
    ...methodsOf(nodes, 'setNodes', 'addNodes', 'updateNode', 'updateNodeData', 'changeParent', 'getNodesBounds'),
    ...methodsOf(edges, 'setEdges', 'addEdges', 'updateEdge', 'updateEdgeData'),
    ...methodsOf(
      viewport,
      'zoomTo',
      'setViewport',
      'setCenter',
      'fitBounds',
      'screenToFlowPosition',
      'flowToScreenPosition',
    ),
    ...methodsOf(inject(FitViewController), 'fitView'),
    ...methodsOf(inject(FlowDeletion), 'deleteElements'),
    ...methodsOf(inject(NodeIntersections), 'getIntersectingNodes', 'isNodeIntersecting'),
    ...methodsOf(inject(FlowTransactions), 'transact'),
    getNodes: () => [...nodes.list()],
    getNode: (id) => nodes.node(id),
    getInternalNode: (id) => nodes.internalNode(id),
    // One by one, so that a reader does not follow the nodes that are not selected.
    getSelectedNodes: () => selection.nodeIds().flatMap((id) => nodes.node(id) ?? []),
    getEdges: () => [...edges.list()],
    // Not `edge(id)`: as upstream, the default edge options are not part of the edge.
    getEdge: (id) => edges.list().find((edge) => edge.id === id),
    getSelectedEdges: () => edges.list().filter(({ selected }) => selected),
    getNodeConnections: (query) => [...edges.connections(query)],
    zoomIn: (options) => viewport.zoomBy(defaults.zoomStep, options),
    zoomOut: (options) => viewport.zoomBy(1 / defaults.zoomStep, options),
    getZoom: () => viewport.viewport().zoom,
    getViewport,
    toObject: () => ({
      nodes: nodes.list().map((node) => ({ ...node })),
      edges: edges.list().map((edge) => ({ ...edge })),
      viewport: getViewport(),
    }),
    setInteractive: (interactive) => {
      void commands.execute('flow.setInteractive', { interactive });
    },
  };
}
