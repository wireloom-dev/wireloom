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
    const hasSize = geometry !== undefined && geometry.dimensions.width > 0 && geometry.dimensions.height > 0;
    return {
      ...(geometry && {
        transform: `translate(${String(geometry.positionAbsolute.x)}px,${String(geometry.positionAbsolute.y)}px)`,
        'z-index': String(geometry.z),
      }),
      ...(!hasSize && { visibility: 'hidden' }),
      ...declarations,
      ...(width !== undefined && { width: `${String(width)}px` }),
      ...(height !== undefined && { height: `${String(height)}px` }),
      // The kit does not render a hidden node at all; an element of the application stays.
      ...(node?.hidden && { display: 'none' }),
    };
  };
}
