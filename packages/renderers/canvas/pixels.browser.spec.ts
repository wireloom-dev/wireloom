import { Component, ViewEncapsulation } from '@angular/core';
import { MarkerType } from '@wireloom/core';
import { page as browser } from 'vitest/browser';
import { node, openPage, type CanvasPage } from './canvas-page.test-d';
import { blurred, channels, furthest, graph, looks, screenshot, type Picture } from './pictures.test-d';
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
 * Without a graphics card a browser may draw the page with the processor and the canvas with a graphics card it
 * emulates. The two smooth an edge differently, up to 119 apart, and that is not what is tested here. So the canvas is
 * asked for the processor too, with the option of the platform for it.
 *
 * A letter in the page is smoothed for the three colours of a pixel separately, and on a canvas that can be seen
 * through it is not. So text is compared in grey and as an average over three by three pixels.
 *
 * The nodes are drawn by the browser on both pages, and smoothed in another way when a canvas is below them: their text
 * up to 120 apart, and in some runs of Chromium a border too, 92 apart. They say nothing about the edges, so they are
 * not in the pictures, and what they would cover of an edge is. A test of its own has them above the edges.
 */
const TOLERANCE = 64;

beforeEach(() => {
  const getContext = Object.getOwnPropertyDescriptor(HTMLCanvasElement.prototype, 'getContext')?.value as (
    type: string,
    options?: object,
  ) => unknown;
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (
    this: HTMLCanvasElement,
    type,
    options,
  ) {
    return getContext.call(this, type, { ...(options as object | undefined), willReadFrequently: true }) as null;
  });
});

afterEach(() => {
  vi.restoreAllMocks();
});

/** The flow without its nodes. */
const picture = (root: HTMLElement): Promise<ImageData> => {
  for (const element of root.querySelectorAll<HTMLElement>('.angular-flow__node')) element.style.opacity = '0';
  return screenshot(root);
};

/** The largest difference between the two layers. */
async function compare(prepare: (page: CanvasPage) => void, read: (image: ImageData) => Picture = channels) {
  await browser.viewport(640, 440);
  const svg = await openPage(prepare, [], Look);
  expect(svg.canvas()).toBeNull();
  const expected = await picture(svg.root);
  const drawn = await openPage(prepare, provideCanvasEdgeLayer(), Look);
  // Otherwise SVG would be compared with itself.
  expect(drawn.svgIds()).toEqual([]);
  const actual = await picture(drawn.root);
  expect([actual.width, actual.height]).toEqual([expected.width, expected.height]);
  return furthest(read(expected), read(actual));
}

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

  it('and a node covers the line below it', async () => {
    await browser.viewport(640, 440);
    const { root } = await openPage(
      (page) => {
        page.ink.set('#000');
        page.nodes.set([node('a', 20, 20), node('b', 20, 330), node('over', 20, 175, { data: { label: '' } })]);
        page.edges.set([{ id: 'ab', type: 'straight', source: 'a', target: 'b', style: { strokeWidth: 6 } }]);
      },
      provideCanvasEdgeLayer(),
      Look,
    );
    const { data, width } = await screenshot(root);
    // Down the middle of the line: free, below the node, and free again.
    expect([130, 195, 280].map((y) => data[(y * width + 70) * 4])).toEqual([0, 255, 0]);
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
      pictures.push(channels(await picture(root)));
    }
    const [a = [], b = []] = pictures;
    expect(furthest(a, b)).toBeGreaterThan(TOLERANCE);
  });
});
