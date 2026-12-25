/* The page and the pictures of the canvas layer, for the specs of this one. With this name the file is not shipped. */

/* eslint-disable wl/layers -- helpers of the tests of this package, which no entry point has */
export { CanvasPage, node, nodeSize, openPage } from '../canvas/canvas-page.test-d';
export { blurred, channels, furthest, graph, looks, screenshot, type Picture } from '../canvas/pictures.test-d';
/* eslint-enable wl/layers */

/** Counts the draws of the graphics card, so that no test passes without one by mistake. */
export function countDraws(): { readonly count: number } {
  const draws = vi.spyOn(WebGL2RenderingContext.prototype, 'drawArraysInstanced');
  return {
    get count() {
      return draws.mock.calls.length;
    },
  };
}

/** The canvas for WebGL in a flow. It is the one that comes first. */
export function webglCanvas(root: ParentNode): HTMLCanvasElement {
  const canvas = root.querySelector<HTMLCanvasElement>('.angular-flow__viewport-back > canvas');
  if (!canvas) throw new Error('No canvas for WebGL.');
  return canvas;
}

/** Takes the context of a flow away, as a browser does, and gives it back. */
export function contextOf(root: ParentNode) {
  const canvas = webglCanvas(root);
  const extension = canvas.getContext('webgl2')?.getExtension('WEBGL_lose_context');
  if (!extension) throw new Error('No context to lose.');
  const after = (type: string, act: () => void) =>
    new Promise<void>((resolve) => {
      canvas.addEventListener(
        type,
        // The browser does what the event says when all have heard of it.
        () => setTimeout(resolve),
        { once: true },
      );
      act();
    });
  return {
    lose: () =>
      after('webglcontextlost', () => {
        extension.loseContext();
      }),
    restore: () =>
      after('webglcontextrestored', () => {
        extension.restoreContext();
      }),
  };
}

/** What a flow has on its two canvases, one above the other. */
export function pictureOf(root: ParentNode): ImageData {
  const canvases = [...root.querySelectorAll<HTMLCanvasElement>('.angular-flow__viewport canvas')];
  const { width = 1, height = 1 } = canvases.at(-1) ?? {};
  const context = new OffscreenCanvas(width, height).getContext('2d');
  if (!context) throw new Error('No context.');
  for (const canvas of canvases) if (canvas.style.visibility !== 'hidden') context.drawImage(canvas, 0, 0);
  return context.getImageData(0, 0, width, height);
}

/** Whether a flow has something at a point, or beside it. */
export function hasInk(root: ParentNode, x: number, y: number): boolean {
  const { data, width } = pictureOf(root);
  return [-1, 0, 1].some((row) => [-1, 0, 1].some((column) => data[((y + row) * width + x + column) * 4 + 3] !== 0));
}
