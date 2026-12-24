import { getBoundsOfRects, type Rect } from '@wireloom/kernel';

/** Where the origin of the diagram is in the box of the flow, in pixels of that box, and how large it is shown. */
export interface Place {
  readonly x: number;
  readonly y: number;
  readonly zoom: number;
}

/**
 * The element that moves and zooms: the outermost one around a node that has a transform.
 *
 * @param root - the element of the flow
 * @param node - any node
 * @param view - the window
 */
export function layerAround(root: Element, node: Element | null | undefined, view: Window): HTMLElement | undefined {
  let layer: HTMLElement | undefined;
  for (let element = node?.parentElement; element && element !== root; element = element.parentElement) {
    if (view.getComputedStyle(element).transform !== 'none') layer = element;
  }
  return layer;
}

/**
 * Where a layer is, whatever is around the flow.
 *
 * @param root - the element of the flow
 * @param layer - from {@link layerAround}
 * @param view - the window
 */
export function placeOf(root: HTMLElement, layer: HTMLElement, view: Window): Place {
  const [outer, inner] = [root.getBoundingClientRect(), layer.getBoundingClientRect()];
  const scale = outer.width / root.offsetWidth;
  return {
    x: (inner.left - outer.left) / scale - root.clientLeft,
    y: (inner.top - outer.top) / scale - root.clientTop,
    zoom: new DOMMatrix(view.getComputedStyle(layer).transform).a,
  };
}

/**
 * The rectangle around everything in a layer, in its own coordinates.
 *
 * @param layer - from {@link layerAround}
 * @param scale - how large one of its pixels is on the screen
 * @param known - the rectangles of the nodes
 * @param ignores - what not to look at
 */
export function boundsOf(
  layer: HTMLElement,
  scale: number,
  known: readonly Rect[],
  ignores: (element: Element) => boolean,
): Rect {
  const origin = layer.getBoundingClientRect();
  const found = [...known];
  const add = ({ left, top, width, height }: DOMRect): void => {
    found.push({
      x: (left - origin.left) / scale,
      y: (top - origin.top) / scale,
      width: width / scale,
      height: height / scale,
    });
  };
  const look = (element: Element): void => {
    if (ignores(element)) return;
    if (element instanceof SVGSVGElement) {
      // The box of an edge has nothing to do with its line.
      const { x, y, width, height } = element.getBBox();
      const matrix = element.getScreenCTM();
      if (!matrix || (width === 0 && height === 0)) return;
      const from = new DOMPoint(x, y).matrixTransform(matrix);
      const to = new DOMPoint(x + width, y + height).matrixTransform(matrix);
      add(new DOMRect(from.x, from.y, to.x - from.x, to.y - from.y));
    } else if (element.children.length === 0) {
      const box = element.getBoundingClientRect();
      // An empty layer for elements to come is as wide as the flow, and may be as high.
      const isLayer = Math.abs(box.width - origin.width) < 1 && Math.abs(box.height - origin.height) < 1;
      if (box.width > 0 && box.height > 0 && !isLayer) add(box);
    } else for (const child of element.children) look(child);
  };
  for (const child of layer.children) look(child);
  return found.reduce(getBoundsOfRects);
}
