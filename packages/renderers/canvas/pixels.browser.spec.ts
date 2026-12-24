import { Component, ViewEncapsulation } from '@angular/core';
import { MarkerType, type Edge } from '@wireloom/core';
import { page as browser } from 'vitest/browser';
import { node, openPage, type CanvasPage } from './canvas-page.test-d';
import { provideCanvasEdgeLayer } from './public-api';

/** The look of the page. A file that is no spec may not have styles. */
@Component({
  selector: 'app-look',
  template: '',
  styleUrl: '../../core/styles/style.css',
  encapsulation: ViewEncapsulation.None,
})
class Look {}

/*
 * The canvas against the SVG layer, pixel by pixel, as screenshots of the page.
 *
 * Both are drawn by the same browser from the same curves, and differ in how the edge of a shape is smoothed: SVG is
 * painted with the page and the canvas on its own. No channel of a pixel may be more than 64 of 255 apart. The lines
 * are black on white, so a line that is one pixel off is 127 apart where it covers two halves of a pixel, and 255
 * elsewhere; the last test proves that it fails. The largest difference that was measured
 * is 63, where a dash ends on a curve, whose length the two measure differently, 54 without dashes and 16 for text.
 *
 * A letter in the page is smoothed for the three colours of a pixel separately, and on a canvas that can be seen
 * through it is not. So text is compared in grey and as an average over three by three pixels.
 */
const TOLERANCE = 64;

type Picture = readonly Float32Array[];

const screenshot = async (root: HTMLElement): Promise<ImageData> => {
  const element = root.querySelector('wire-loom');
  if (!element) throw new Error('No flow.');
  // The clock of the canvas stands at 0, and so do the dashes of SVG.
  for (const animation of document.getAnimations()) {
    animation.pause();
    animation.currentTime = 0;
  }
  const png = await browser.screenshot({ element, save: false });
  const bitmap = await createImageBitmap(await (await fetch(`data:image/png;base64,${png}`)).blob());
  const context = new OffscreenCanvas(bitmap.width, bitmap.height).getContext('2d');
  if (!context) throw new Error('No context.');
  context.drawImage(bitmap, 0, 0);
  return context.getImageData(0, 0, bitmap.width, bitmap.height);
};

const channels = ({ data }: ImageData): Picture =>
  [0, 1, 2].map((channel) => Float32Array.from({ length: data.length / 4 }, (_, at) => data[at * 4 + channel] ?? 0));

const blurred = ({ data, width }: ImageData): Picture => {
  const grey = Float32Array.from({ length: data.length / 4 }, (_, at) => {
    const [red = 0, green = 0, blue = 0] = data.subarray(at * 4, at * 4 + 3);
    return (red + green + blue) / 3;
  });
  const around = [-1, 0, 1].flatMap((row) => [-1, 0, 1].map((column) => row * width + column));
  return [grey.map((own, at) => around.reduce((sum, step) => sum + (grey[at + step] ?? own), 0) / 9)];
};

const furthest = (a: Picture, b: Picture): number =>
  a.reduce(
    (most, channel, index) =>
      channel.reduce((max, value, at) => Math.max(max, Math.abs(value - (b[index]?.[at] ?? 0))), most),
    0,
  );

/** The largest difference between the two layers. */
async function compare(prepare: (page: CanvasPage) => void, read: (image: ImageData) => Picture = channels) {
  await browser.viewport(640, 440);
  const svg = await openPage(prepare, [], Look);
  expect(svg.canvas()).toBeNull();
  const expected = await screenshot(svg.root);
  const drawn = await openPage(prepare, provideCanvasEdgeLayer(), Look);
  // Otherwise SVG would be compared with itself.
  expect(drawn.svgIds()).toEqual([]);
  const actual = await screenshot(drawn.root);
  expect([actual.width, actual.height]).toEqual([expected.width, expected.height]);
  return furthest(read(expected), read(actual));
}

/** Where the edges start and end: in every direction, and none on another one. See `one stroke` below for those. */
const places = [
  [20, 20, 130, 130],
  [240, 20, 460, 90],
  [150, 80, 20, 330],
  [300, 190, 470, 340],
  [320, 330, 170, 250],
] as const;

/** Every type of the kit. */
const graph = (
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

const looks: Record<string, Partial<Edge>> = {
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

describe('the canvas looks like SVG', () => {
  it.each(Object.keys(looks))('%s', async (name) => {
    expect(
      await compare((page) => {
        graph(page, looks[name] ?? {});
      }),
    ).toBeLessThan(TOLERANCE);
  });

  it('in the dark, with the colour of the theme for markers', async () => {
    const difference = await compare((page) => {
      graph(page, { markerEnd: { type: MarkerType.ArrowClosed } });
      page.scheme.set('dark');
      page.ink.set(null);
    });
    expect(difference).toBeLessThan(TOLERANCE);
  });

  it.each([0.5, 1.7])('at a zoom of %d, moved by a part of a pixel', async (zoom) => {
    const difference = await compare((page) => {
      graph(page, { markerEnd: { type: MarkerType.ArrowClosed }, animated: true });
      page.viewport.set({ x: 300.4 - 300 * zoom, y: 200.7 - 200 * zoom, zoom });
    });
    expect(difference).toBeLessThan(TOLERANCE);
  });

  it.each([
    ['', {}],
    [
      ' with styles',
      {
        labelStyle: { fill: '#0d47a1', fontWeight: 700, fontSize: 18 },
        labelBgStyle: { fill: '#ffcc00', fillOpacity: 0.7, color: '#fff' },
        labelBgPadding: [8, 4] as [number, number],
        labelBgBorderRadius: 6,
      },
    ],
    [' without a background', { labelShowBg: false }],
  ])('labels%s', async (_, look) => {
    const difference = await compare((page) => {
      graph(page, { label: 'A label', ...look });
    }, blurred);
    expect(difference).toBeLessThan(TOLERANCE);
  });

  it('and the comparison sees a line that is one pixel off', async () => {
    await browser.viewport(640, 440);
    const pictures: Picture[] = [];
    for (const y of [0, 1]) {
      const { root } = await openPage(
        (page) => {
          graph(page, {}, ['step']);
          page.viewport.set({ x: 0, y, zoom: 1 });
        },
        provideCanvasEdgeLayer(),
        Look,
      );
      for (const element of root.querySelectorAll<HTMLElement>('.angular-flow__node')) element.style.opacity = '0';
      pictures.push(channels(await screenshot(root)));
    }
    const [a = [], b = []] = pictures;
    expect(furthest(a, b)).toBeGreaterThan(TOLERANCE);
  });
});
