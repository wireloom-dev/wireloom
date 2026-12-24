import { computed, linkedSignal, type Signal } from '@angular/core';
import type { Node } from '@wireloom/kernel';
import type { FlowOptions, NodesState } from '../contracts';
import type { NodeContext, NodeProps } from '../types';

/** What the properties of a node are read from. */
interface Source {
  readonly id: Signal<string>;
  readonly node: Signal<Node>;
  readonly nodes: NodesState;
  readonly options: FlowOptions;
}

/** How each property is found. A field of the node wins over the option of the flow, as upstream. */
const properties: { readonly [Key in keyof NodeProps]-?: (source: Source) => NodeProps[Key] } = {
  id: ({ id }) => id(),
  // As upstream, an empty name is no name.
  type: ({ node }) => (node().type ? String(node().type) : 'default'),
  data: ({ node }) => node().data,
  selected: ({ node }) => node().selected ?? false,
  dragging: ({ node }) => node().dragging ?? false,
  draggable: ({ node, options }) => node().draggable ?? options.get('nodesDraggable')(),
  selectable: ({ node, options }) => node().selectable ?? options.get('elementsSelectable')(),
  isConnectable: ({ node, options }) => node().connectable ?? options.get('nodesConnectable')(),
  deletable: ({ node }) => node().deletable ?? true,
  positionAbsoluteX: ({ id, node, nodes }) => nodes.geometry(id())?.positionAbsolute.x ?? node().position.x,
  positionAbsoluteY: ({ id, node, nodes }) => nodes.geometry(id())?.positionAbsolute.y ?? node().position.y,
  width: ({ id, nodes }) => nodes.geometry(id())?.dimensions.width ?? 0,
  height: ({ id, nodes }) => nodes.geometry(id())?.dimensions.height ?? 0,
  zIndex: ({ id, nodes }) => nodes.geometry(id())?.z ?? 0,
  parentId: ({ node }) => node().parentId,
  sourcePosition: ({ node }) => node().sourcePosition,
  targetPosition: ({ node }) => node().targetPosition,
  dragHandle: ({ node }) => node().dragHandle,
};

/** One getter per property. The first read replaces it with the signal, on the context itself. */
const prototype = /* @__PURE__ */ Object.defineProperties(
  {},
  Object.fromEntries(
    Object.entries(properties).map(([name, read]) => [
      name,
      {
        enumerable: true,
        get(this: { readonly source: Source }): Signal<unknown> {
          const value = computed(() => read(this.source));
          Object.defineProperty(this, name, { value, enumerable: true });
          return value;
        },
      },
    ]),
  ),
);

/**
 * The context of a node. Each property is made when it is first read, so a node that uses two of
 * them pays for two.
 *
 * It keeps the last value of a node that is gone: content in a portal is rendered before the view of
 * the node goes, in the same change detection.
 *
 * @param id - the node
 * @param nodes - the nodes of the flow
 * @param options - the options of the flow
 */
export function createNodeContext(id: Signal<string>, nodes: NodesState, options: FlowOptions): NodeContext {
  const node = linkedSignal<Node | undefined, Node>({
    source: () => nodes.node(id()),
    computation: (now, before) => now ?? before?.value ?? { id: '', position: { x: 0, y: 0 }, data: {} },
  });
  const source: Source = { id, node, nodes, options };
  return Object.create(prototype, { source: { value: source } }) as NodeContext;
}
