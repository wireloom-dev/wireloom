import type { Node, NodeGeometry } from '@wireloom/kernel';
import { toDeclarations, type Declarations } from './declarations';

/** What a node writes to the style of its element. */
export type StyleReader = (
  node: Node | undefined,
  geometry: NodeGeometry | undefined,
  isMeasured: boolean,
) => Declarations;

/**
 * Makes a reader that parses the `style` of a node again only when the application has replaced it.
 *
 * The order is upstream's: the style of the node wins over the place and the stacking order, and a size that
 * is a field of the node wins over its style.
 */
export function createStyleReader(): StyleReader {
  let style: Node['style'];
  let declarations: Declarations = {};
  return (node, geometry, isMeasured) => {
    if (node?.style !== style) {
      style = node?.style;
      declarations = toDeclarations(style);
    }
    const width = node?.width ?? (isMeasured ? undefined : node?.initialWidth);
    const height = node?.height ?? (isMeasured ? undefined : node?.initialHeight);
    // Written field by field: this runs for every node at the start, and for each step of a drag.
    const result: Record<string, string> = {};
    if (geometry) {
      const { x, y } = geometry.positionAbsolute;
      result['transform'] = `translate(${String(x)}px,${String(y)}px)`;
      result['z-index'] = String(geometry.z);
    }
    if (!geometry || !(geometry.dimensions.width > 0 && geometry.dimensions.height > 0))
      result['visibility'] = 'hidden';
    if (style) Object.assign(result, declarations);
    if (width !== undefined) result['width'] = `${String(width)}px`;
    if (height !== undefined) result['height'] = `${String(height)}px`;
    // The kit does not render a hidden node at all; an element of the application stays.
    if (node?.hidden) result['display'] = 'none';
    return result;
  };
}
