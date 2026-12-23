// What measure.mjs drives. A frame is: one state change, one change detection, one animation frame.
import type { ApplicationRef, WritableSignal } from '@angular/core';
import type { FlowView } from './flow/flow-view';
import type { WebGlEdgeRenderer } from './layers/webgl';

type Viewport = { x: number; y: number; zoom: number };

const frame = () => new Promise<number>((resolve) => requestAnimationFrame(resolve));
const median = (values: number[]) => [...values].sort((a, b) => a - b)[values.length >> 1] ?? 0;

export function installBench(app: ApplicationRef, flow: FlowView, viewport: WritableSignal<Viewport>): void {
  const base = viewport();
  /** Median time from frame to frame, and the script time of the change inside it. */
  const run = async (change: (i: number) => void) => {
    const intervals: number[] = [];
    const script: number[] = [];
    const started = performance.now();
    let last = await frame();
    for (let i = 0; i < 65 && (i < 8 || performance.now() - started < 4000); i++) {
      const from = performance.now();
      change(i);
      app.tick();
      const spent = performance.now() - from;
      const now = await frame();
      if (i >= 5 || (i >= 2 && performance.now() - started > 4000)) {
        intervals.push(now - last);
        script.push(spent);
      }
      last = now;
    }
    viewport.set(base);
    return { frame: median(intervals), script: median(script) };
  };
  const bench = {
    ready: () => (flow.takenOver() ? flow.painted() : true),
    pan: () => run((i) => viewport.set({ ...base, x: base.x + 60 * Math.sin(i / 6) })),
    zoom: () =>
      run((i) => {
        const k = 1 + 0.08 * Math.sin(i / 4);
        viewport.set({ x: 600 - (600 - base.x) * k, y: 400 - (400 - base.y) * k, zoom: base.zoom * k });
      }),
    drag: () => {
      const index = Math.floor(flow.graph().nodes.length / 2);
      const node = flow.graph().nodes[index];
      const from = node?.position() ?? { x: 0, y: 0 };
      return run((i) => flow.moveNode(index, { x: from.x + 40 * Math.sin(i / 5), y: from.y + 40 * Math.cos(i / 5) }));
    },
    /** Spatial index against colour picking, on points near edges. */
    hits: (queries: number) => {
      const { gpu, renderer, view } = flow.internals();
      if (!gpu || !renderer || !('pick' in renderer)) return null;
      const webgl = renderer as WebGlEdgeRenderer;
      const points = Array.from({ length: queries }, (_, i) => {
        const edge = (i * 7919) % gpu.edges.length;
        const o = (gpu.scene.first[edge] ?? 0) * 8;
        const c = gpu.scene.curves;
        // The midpoint of the first segment, moved up to 14 units off the curve.
        const mid = (a: number) =>
          ((c[o + a] ?? 0) + 3 * (c[o + a + 2] ?? 0) + 3 * (c[o + a + 4] ?? 0) + (c[o + a + 6] ?? 0)) / 8;
        return [mid(0), mid(1) + ((i % 5) - 2) * 7] as const;
      });
      let from = performance.now();
      const indexed = points.map(([x, y]) => gpu.hits.hit(x, y));
      const index = (performance.now() - from) / queries;
      from = performance.now();
      const picked = points.map(([x, y]) => webgl.pick(x, y, view));
      const pick = (performance.now() - from) / queries;
      const agree = indexed.filter((edge, i) => edge === picked[i]).length;
      const hitBoth = indexed.filter((edge, i) => edge >= 0 === (picked[i] ?? -1) >= 0).length;
      return { index, pick, sameEdge: agree / queries, sameHitOrMiss: hitBoth / queries };
    },
    flow,
    viewport,
  };
  Object.assign(window, { bench });
}
