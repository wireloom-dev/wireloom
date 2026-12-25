/*
 * Adapted from `getDimensions` and `getHandleBounds` of xyflow packages/system/src/utils/dom.ts at
 * 510a0c407862637b4ee4e8c43ef17174e770fce0. The handles come from the registry and the zoom from
 * the state, where upstream asks a selector and a computed style.
 */
import { pointToRendererPoint, type Dimensions, type HandleBounds, type NodeHandleBounds } from '@wireloom/kernel';
import type { HandleDescriptor } from '../types';

/**
 * The size of an element in its own pixels, whatever the zoom.
 *
 * @param element - the element
 * @param zoom - the zoom it is shown with, for an SVG element, which has no size of its own
 */
export function readSize(element: Element, zoom = 1): Dimensions {
  if ('offsetWidth' in element) {
    const { offsetWidth: width, offsetHeight: height } = element as HTMLElement;
    return { width, height };
  }
  const { width, height } = element.getBoundingClientRect();
  return { width: width / zoom, height: height / zoom };
}

/** `DOCUMENT_POSITION_FOLLOWING`. */
const FOLLOWING = 4;

/**
 * Where the handles of a node are, relative to the node.
 *
 * They are in the order of the document, as upstream: an edge that names no handle ends at the
 * first one, and that must not depend on which handle was registered last.
 *
 * @param node - the element of the node
 * @param handles - its handles
 * @param zoom - the zoom of the viewport
 */
export function readHandles(node: Element, handles: readonly HandleDescriptor[], zoom: number): NodeHandleBounds {
  if (handles.length === 0) return { source: null, target: null };
  const corner = node.getBoundingClientRect();
  const bounds = [...handles]
    .sort((a, b) => (a.element.compareDocumentPosition(b.element) & FOLLOWING ? -1 : 1))
    .map(({ id, type, nodeId, position, element }): HandleBounds => {
      const { left, top } = element.getBoundingClientRect();
      // Field by field: a bundler for older browsers turns each spread into a loop.
      const { x, y } = pointToRendererPoint({ x: left, y: top }, [corner.left, corner.top, zoom]);
      const { width, height } = readSize(element, zoom);
      return { id, type, nodeId, position: position(), x, y, width, height };
    });
  const ofType = (type: HandleBounds['type']): HandleBounds[] | null => {
    const found = bounds.filter((handle) => handle.type === type);
    // A copy, because a list that was filled one by one keeps room for more: it stays as long as the node.
    return found.length > 0 ? found.slice() : null;
  };
  return { source: ofType('source'), target: ofType('target') };
}
