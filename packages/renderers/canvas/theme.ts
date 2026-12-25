/** What the theme of the flow says about edges, and about the pictures nodes become far away. */
export interface Theme {
  readonly stroke: string;
  readonly selectedStroke: string;
  readonly strokeWidth: number;
  readonly label: string;
  readonly labelBackground: string;
  readonly fontFamily: string;
  readonly fontWeight: string;
  readonly fontStyle: string;
  readonly node: string;
  readonly nodeBorder: string;
  readonly nodeBorderWidth: number;
  readonly group: string;
  readonly nodeLabel: string;
}

/**
 * The variables of the theme, each on a property that takes such a value and shows nothing on a canvas. So the
 * browser resolves `var()` and `light-dark()`, and nothing else is in the page for it. The last value is for a page
 * without the stylesheet.
 */
const probes: readonly (readonly [property: string, variable: string, otherwise: string])[] = [
  ['stroke', 'edge-stroke', '#b1b1b7'],
  ['stroke-width', 'edge-stroke-width', '1'],
  ['fill', 'edge-stroke-selected', '#555'],
  ['color', 'edge-label-color', 'CanvasText'],
  ['stop-color', 'edge-label-background-color', 'Canvas'],
  ['flood-color', 'node-background-color', 'Canvas'],
  ['lighting-color', 'node-group-background-color', 'transparent'],
  ['column-rule', 'node-border', '1px solid #1a192b'],
  ['caret-color', 'node-color', 'CanvasText'],
];

/**
 * Reads the theme from a canvas, and again when it changes: another colour scheme, another class around the flow,
 * another value of a variable. A transition tells of all of them, so nobody asks for a computed style per frame.
 *
 * @param canvas - the canvas, in the page
 * @param changed - receives the new theme
 * @returns the theme now
 */
export function watchTheme(canvas: HTMLCanvasElement, changed: (theme: Theme) => void): Theme {
  for (const [property, name, otherwise] of probes) {
    canvas.style.setProperty(property, `var(--xy-${name}, var(--xy-${name}-default, ${otherwise}))`);
  }
  const theme = readTheme(canvas);
  canvas.style.setProperty('transition', probes.map(([property]) => `${property} 1ms`).join());
  canvas.addEventListener('transitionend', () => {
    changed(readTheme(canvas));
  });
  return theme;
}

function readTheme(canvas: HTMLCanvasElement): Theme {
  const style = canvas.ownerDocument.defaultView?.getComputedStyle(canvas);
  const read = (property: string): string => style?.getPropertyValue(property) ?? '';
  // Without a layout engine, as in some tests, a width is no number.
  const pixels = (property: string): number => Number.parseFloat(read(property)) || 0;
  return {
    stroke: read('stroke'),
    selectedStroke: read('fill'),
    strokeWidth: pixels('stroke-width'),
    label: read('color'),
    labelBackground: read('stop-color'),
    fontFamily: read('font-family'),
    fontWeight: read('font-weight'),
    fontStyle: read('font-style'),
    node: read('flood-color'),
    nodeBorder: read('column-rule-color'),
    nodeBorderWidth: pixels('column-rule-width'),
    group: read('lighting-color'),
    nodeLabel: read('caret-color'),
  };
}
