import { Directive } from '@angular/core';
import { EDGE_LAYER, EdgeLayer, edgeFlags, type Edge, type EdgeRenderer, type EdgeScene } from '@wireloom/core';

/** Draws the lines of plain edges on a canvas. */
class CanvasLines extends EdgeLayer {
  /** What this layer does not take stays SVG: an edge with a label or a marker, or of a type of its own. */
  override draws({ type, label, markerStart, markerEnd }: Edge): boolean {
    return [undefined, 'default', 'straight'].includes(type) && !label && !markerStart && !markerEnd;
  }

  /** Runs in the browser only. `null` leaves every edge to SVG. */
  override create(canvas: HTMLCanvasElement): EdgeRenderer | null {
    const context = canvas.getContext('2d');
    if (!context) return null;
    let scene: EdgeScene | undefined;
    return {
      setScene: (next) => {
        scene = next;
      },
      // The arrays of the scene have been written in place; `draw` comes next.
      update: () => undefined,
      draw: ({ x, y, zoom, width, height, dpr }) => {
        context.setTransform(1, 0, 0, 1, 0, 0);
        context.clearRect(0, 0, width * dpr, height * dpr);
        if (!scene) return;
        context.setTransform(zoom * dpr, 0, 0, zoom * dpr, x * dpr, y * dpr);
        const { curves, first, flags } = scene;
        for (let edge = 0; edge < flags.length; edge++) {
          const flag = flags[edge] ?? 0;
          if (flag & edgeFlags.hidden) continue;
          context.beginPath();
          for (let at = (first[edge] ?? 0) * 8; at < (first[edge + 1] ?? 0) * 8; at += 8) {
            const [x0 = 0, y0 = 0, x1 = 0, y1 = 0, x2 = 0, y2 = 0, x3 = 0, y3 = 0] = curves.subarray(at, at + 8);
            context.moveTo(x0, y0);
            context.bezierCurveTo(x1, y1, x2, y2, x3, y3);
          }
          context.strokeStyle = flag & edgeFlags.selected ? '#555' : '#b1b1b7';
          context.stroke();
        }
      },
      destroy: () => {
        scene = undefined;
      },
    };
  }
}

@Directive({
  selector: 'wire-loom[appCanvasLines], wl-flow-provider[appCanvasLines]',
  providers: [{ provide: EDGE_LAYER, useFactory: () => new CanvasLines() }],
})
export class CanvasEdges {}
