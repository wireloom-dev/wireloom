import { MarkerType, type Edge } from '@wireloom/core';
import { page as browser } from 'vitest/browser';
import { node, type CanvasPage } from './canvas-page.test-d';

/* Pictures of a flow and their comparison, for the specs in a browser. With this name the file is not shipped. */

/** The colours of a picture, one array for each. */
export type Picture = readonly Float32Array[];

/** The flow as a person sees it. */
export const screenshot = async (root: HTMLElement): Promise<ImageData> => {
  const element = root.querySelector('wire-loom');
  if (!element) throw new Error('No flow.');
  // The clock of the canvas stands at 0, and so do the dashes of SVG.
  for (const animation of document.getAnimations()) {
    animation.pause();
    animation.currentTime = 0;
  }
  const png = await browser.screenshot({ element, save: false });
  const bitmap = await createImageBitmap(await (await fetch(`data:image/png;base64,${png}`)).blob());
  // Not every WebKit has an `OffscreenCanvas`.
  const canvas = document.createElement('canvas');
  Object.assign(canvas, { width: bitmap.width, height: bitmap.height });
  const context = canvas.getContext('2d');
  if (!context) throw new Error('No context.');
  context.drawImage(bitmap, 0, 0);
  return context.getImageData(0, 0, bitmap.width, bitmap.height);
};

/** As it is. */
export const channels = ({ data }: ImageData): Picture =>
  [0, 1, 2].map((channel) => Float32Array.from({ length: data.length / 4 }, (_, at) => data[at * 4 + channel] ?? 0));

/** In grey, and each pixel with the ones around it, for text. */
export const blurred = ({ data, width }: ImageData): Picture => {
  const grey = Float32Array.from({ length: data.length / 4 }, (_, at) => {
    const [red = 0, green = 0, blue = 0] = data.subarray(at * 4, at * 4 + 3);
    return (red + green + blue) / 3;
  });
  const around = [-1, 0, 1].flatMap((row) => [-1, 0, 1].map((column) => row * width + column));
  return [grey.map((own, at) => around.reduce((sum, step) => sum + (grey[at + step] ?? own), 0) / 9)];
};

/** The largest difference between two pictures. */
export const furthest = (a: Picture, b: Picture): number =>
  a.reduce(
    (most, channel, index) =>
      channel.reduce((max, value, at) => Math.max(max, Math.abs(value - (b[index]?.[at] ?? 0))), most),
    0,
  );

/** Where the edges start and end: in every direction, and none on another one. See `one stroke` below for those. */
const places = [
  [20, 20, 130, 130],
  [240, 20, 460, 90],
  [150, 80, 20, 330],
  [300, 190, 470, 340],
  [320, 330, 170, 250],
] as const;

/** Every type of the kit. */
export const graph = (
  page: CanvasPage,
  look: Partial<Edge>,
  types = ['default', 'straight', 'step', 'smoothstep', 'simplebezier'],
) => {
  page.nodes.set(
    places.flatMap(([x, y, x2, y2], index) => [node(`a${String(index)}`, x, y), node(`b${String(index)}`, x2, y2)]),
  );
  page.ink.set('#000');
  page.markerColor.set(null);
  page.edges.set(
    types.map((type, index) => ({ id: type, type, source: `a${String(index)}`, target: `b${String(index)}`, ...look })),
  );
};

/** What an edge may look like. */
export const looks: Record<string, Partial<Edge>> = {
  'the built-in types': {},
  'selected edges': { selected: true },
  'animated edges': { animated: true },
  'closed arrows at both ends': {
    markerStart: { type: MarkerType.ArrowClosed },
    markerEnd: { type: MarkerType.ArrowClosed },
  },
  'open arrows, one of its own size and colour': {
    markerStart: { type: MarkerType.Arrow },
    markerEnd: { type: MarkerType.Arrow, width: 24, height: 30, color: '#c00', strokeWidth: 2 },
  },
  'arrows that do not grow with the line, or do not turn': {
    style: { strokeWidth: 3 },
    markerStart: { type: MarkerType.ArrowClosed, markerUnits: 'userSpaceOnUse', width: 30, height: 30 },
    markerEnd: { type: MarkerType.ArrowClosed, orient: '45' },
  },
  'a line with a style': { style: { stroke: '#00695c', strokeWidth: '4px', strokeDasharray: '12 4 2' } },
  'a faded line': { style: { strokeWidth: 6, opacity: 0.4 } },
};
