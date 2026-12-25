import { Component, ViewEncapsulation } from '@angular/core';
import { MarkerType, type Edge } from '@wireloom/core';
import { provideCanvasEdgeLayer } from '@wireloom/renderers/canvas';
import { page as browser } from 'vitest/browser';
import { provideWebglEdgeLayer } from './public-api';
import {
  blurred,
  countDraws,
  furthest,
  graph,
  looks,
  node,
  openPage,
  screenshot,
  webglCanvas,
  type CanvasPage,
} from './webgl-page.test-d';

/** The look of the page. A file that is no spec may not have styles. */
@Component({
  selector: 'app-look',
  template: '',
  styleUrl: '../../core/styles/style.css',
  encapsulation: ViewEncapsulation.None,
})
class Look {}

/**
 * How far a pixel may be from the one of the canvas, of 255, in grey and with the eight around it. A shift by half a
 * pixel would be more. The graphics card and the canvas do not smooth edges the same way, and the canvas gives a line
 * as thin as a pixel no corners, so a single pixel at a corner may differ by half.
 */
const TOLERANCE = 40;
/** Where a dash of a wide line goes around a corner, the canvas has a small triangle more. */
const CORNERS_OF_DASHES = 70;

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

async function compare(prepare: (page: CanvasPage) => void) {
  await browser.viewport(640, 440);
  const canvas = await openPage(prepare, provideCanvasEdgeLayer(), Look);
  const expected = await screenshot(canvas.root);
  const draws = countDraws();
  const webgl = await openPage(prepare, provideWebglEdgeLayer(), Look);
  expect(webgl.svgIds()).toEqual([]);
  // Otherwise the canvas would be compared with itself.
  expect(draws.count).toBeGreaterThan(0);
  expect(webglCanvas(webgl.root).style.visibility).toBe('');
  return furthest(blurred(expected), blurred(await screenshot(webgl.root)));
}

describe('WebGL looks like the canvas', () => {
  it.each(Object.keys(looks))('%s', async (name) => {
    expect(
      await compare((page) => {
        graph(page, looks[name] ?? {});
      }),
    ).toBeLessThan(name === 'a line with a style' ? CORNERS_OF_DASHES : TOLERANCE);
  });

  it('in the dark, with the colour of the theme for markers', async () => {
    const difference = await compare((page) => {
      graph(page, { markerEnd: { type: MarkerType.ArrowClosed } });
      page.scheme.set('dark');
      page.ink.set(null);
    });
    expect(difference).toBeLessThan(TOLERANCE);
  });

  it.each([0.3, 0.5, 1.7, 4])('at a zoom of %d, moved by a part of a pixel', async (zoom) => {
    const difference = await compare((page) => {
      graph(page, { markerEnd: { type: MarkerType.ArrowClosed }, animated: true });
      page.viewport.set({ x: 300.4 - 300 * zoom, y: 200.7 - 200 * zoom, zoom });
    });
    expect(difference).toBeLessThan(TOLERANCE);
  });

  it.each(['rebeccapurple', 'rgba(0, 100, 0, 0.5)', 'hsl(20 80% 40%)', 'oklch(0.6 0.2 30)', 'lab(50% 40 59)'])(
    'the colour %s',
    async (stroke) => {
      const difference = await compare((page) => {
        graph(page, { style: { stroke, strokeWidth: 6 } });
      });
      expect(difference).toBeLessThan(TOLERANCE);
    },
  );

  it('labels', async () => {
    const difference = await compare((page) => {
      graph(page, { label: 'A label' });
    });
    expect(difference).toBeLessThan(TOLERANCE);
  });

  it('edges that cross', async () => {
    const difference = await compare((page) => {
      page.ink.set('#000');
      page.nodes.set([node('a', 20, 40), node('b', 480, 320), node('c', 480, 40), node('d', 20, 320)]);
      const look: Partial<Edge> = { style: { strokeWidth: 5 } };
      page.edges.set([
        { id: 'ab', type: 'straight', source: 'a', target: 'b', ...look },
        { id: 'cd', type: 'step', source: 'c', target: 'd', ...look },
      ]);
    });
    expect(difference).toBeLessThan(TOLERANCE);
  });

  it('on a screen with two pixels in one of the page', async () => {
    // The page itself has one here, so the picture is twice as large and made smaller again.
    vi.stubGlobal('devicePixelRatio', 2);
    const difference = await compare((page) => {
      graph(page, { markerEnd: { type: MarkerType.ArrowClosed } });
    });
    expect(difference).toBeLessThan(TOLERANCE);
    const canvas = document.querySelector<HTMLCanvasElement>('.angular-flow__viewport-back > canvas');
    expect([canvas?.width, canvas?.height]).toEqual([1200, 800]);
  });
});
