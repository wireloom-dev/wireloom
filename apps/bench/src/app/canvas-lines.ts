import { EdgeLayer, type EdgeRenderer, type EdgeScene } from '@wireloom/core';

/**
 * The smallest edge layer there can be: thin grey curves on a 2D canvas. It proves that the scenarios do not
 * depend on SVG edges, until there is a package with a renderer. Do not read its numbers.
 */
export class CanvasLines extends EdgeLayer {
  override draws(): boolean {
    return true;
  }

  override create(canvas: HTMLCanvasElement): EdgeRenderer | null {
    const context = canvas.getContext('2d');
    if (!context) return null;
    let scene: EdgeScene | undefined;
    return {
      setScene: (next) => {
        scene = next;
      },
      // The arrays of the scene are read again with every frame.
      update: () => undefined,
      draw: ({ x, y, zoom, width, height, dpr }) => {
        canvas.width = width * dpr;
        canvas.height = height * dpr;
        if (!scene) return;
        context.setTransform(zoom * dpr, 0, 0, zoom * dpr, x * dpr, y * dpr);
        context.strokeStyle = '#b1b1b7';
        context.beginPath();
        const { curves, first } = scene;
        const end = (first.at(-1) ?? 0) * 8;
        for (let at = 0; at < end; at += 8) {
          const [x0 = 0, y0 = 0, x1 = 0, y1 = 0, x2 = 0, y2 = 0, x3 = 0, y3 = 0] = curves.subarray(at, at + 8);
          context.moveTo(x0, y0);
          context.bezierCurveTo(x1, y1, x2, y2, x3, y3);
        }
        context.stroke();
      },
      destroy: () => {
        scene = undefined;
      },
    };
  }
}
