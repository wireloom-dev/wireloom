import type { Provider } from '@angular/core';
import { EdgeLayer, plainEdge, STROKE, STROKE_SELECTED, type EdgeRenderer, type LayerView } from '../flow/edge-layer';
import { hullBounds } from '../flow/geometry';
import { HIDDEN, SELECTED, type EdgeScene } from '../flow/scene';

/** Segments per `stroke()`: one path holding 100k curves is far slower than many small paths. */
const BATCH = 200;

const css = (rgba: number) =>
  `rgba(${String(rgba & 255)},${String((rgba >> 8) & 255)},${String((rgba >> 16) & 255)},${String((rgba >>> 24) / 255)})`;

function createCanvasRenderer(canvas: HTMLCanvasElement, context: CanvasRenderingContext2D): EdgeRenderer {
  let scene: EdgeScene | undefined;
  let boxes = new Float32Array(0);
  const bound = (edge: number) => {
    if (!scene) return;
    for (let s = scene.first[edge] ?? 0; s < (scene.first[edge + 1] ?? 0); s++)
      boxes.set(hullBounds(scene.curves, s * 8), s * 4);
  };
  return {
    setScene(next) {
      scene = next;
      boxes = new Float32Array(next.curves.length / 2);
      for (let e = 0; e < next.flags.length; e++) bound(e);
    },
    update(edges) {
      edges.forEach(bound);
    },
    draw(view: LayerView) {
      const width = Math.round(view.width * view.dpr);
      const height = Math.round(view.height * view.dpr);
      if (canvas.width !== width || canvas.height !== height) Object.assign(canvas, { width, height });
      context.setTransform(1, 0, 0, 1, 0, 0);
      context.clearRect(0, 0, width, height);
      if (!scene) return;
      const k = view.zoom * view.dpr;
      context.setTransform(k, 0, 0, k, view.x * view.dpr, view.y * view.dpr);
      const left = -view.x / view.zoom;
      const top = -view.y / view.zoom;
      const right = left + view.width / view.zoom;
      const bottom = top + view.height / view.zoom;
      const c = scene.curves;
      let color = -1;
      context.lineWidth = 1;
      let pending = 0;
      const flush = () => {
        if (pending) context.stroke();
        context.beginPath();
        pending = 0;
      };
      flush();
      for (let e = 0; e < scene.flags.length; e++) {
        const flags = scene.flags[e] ?? 0;
        if (flags & HIDDEN) continue;
        const paint = flags & SELECTED ? STROKE_SELECTED : STROKE;
        for (let s = scene.first[e] ?? 0; s < (scene.first[e + 1] ?? 0); s++) {
          const b = s * 4;
          if ((boxes[b] ?? 0) > right || (boxes[b + 2] ?? 0) < left) continue;
          if ((boxes[b + 1] ?? 0) > bottom || (boxes[b + 3] ?? 0) < top) continue;
          // A change of style ends the batch, so paint order stays array order.
          if (color !== paint) {
            flush();
            color = paint;
            context.strokeStyle = css(color);
          }
          const o = s * 8;
          context.moveTo(c[o] ?? 0, c[o + 1] ?? 0);
          context.bezierCurveTo(c[o + 2] ?? 0, c[o + 3] ?? 0, c[o + 4] ?? 0, c[o + 5] ?? 0, c[o + 6] ?? 0, c[o + 7] ?? 0);
          if (++pending === BATCH) flush();
        }
      }
      flush();
    },
    destroy() {
      scene = undefined;
    },
  };
}

class CanvasEdgeLayer extends EdgeLayer {
  readonly draws = plainEdge;
  create(canvas: HTMLCanvasElement): EdgeRenderer | null {
    const context = canvas.getContext('2d');
    return context && createCanvasRenderer(canvas, context);
  }
}

export const provideCanvasEdgeLayer = (): Provider => ({ provide: EdgeLayer, useClass: CanvasEdgeLayer });
