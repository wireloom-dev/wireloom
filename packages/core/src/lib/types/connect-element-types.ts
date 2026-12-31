import { computed, inject } from '@angular/core';
import { edgePaths } from '@wireloom/kernel';
import {
  EDGE_PATHS,
  ElementTypes,
  injectExtensions,
  type ElementType,
  type ElementTypeLists,
  type Unregister,
} from '@wireloom/primitives';
import { builtIn } from '../nodes/node-look';
import { EdgeTypeRegistry, NodeTypeRegistry } from './type-registry';

/** Those of the kit, then those of the application. One that has been replaced is the application's. */
function typesOf(kit: readonly string[], own: readonly string[]): ElementType[] {
  const custom = new Set(own);
  return [...new Set([...kit, ...own])].map((type) => ({ type, custom: custom.has(type) }));
}

/** Tells the flow which types of nodes and edges the kit and the application draw. */
export function connectElementTypes(): Unregister {
  const [nodeTypes, edgeTypes] = [inject(NodeTypeRegistry), inject(EdgeTypeRegistry)];
  const paths = injectExtensions(EDGE_PATHS).flatMap((added) => Object.keys(added));
  const lists: ElementTypeLists = {
    nodes: computed(() => typesOf(builtIn, nodeTypes.names())),
    edges: computed(() => typesOf(Object.keys(edgePaths), [...paths, ...edgeTypes.names()])),
  };
  return inject(ElementTypes).connect(lists);
}
