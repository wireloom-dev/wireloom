// The recordings of upstream's `XYPanZoom`, played through the input pipeline and the gestures. The kernel
// replays them through its session (interaction/panzoom/replay.spec.ts); here the runtime around it is real.
import { signal } from '@angular/core';
import type { PanZoomOptions, Viewport } from '@wireloom/kernel';
// eslint-disable-next-line wl/layers -- the fixture belongs to the kernel, and a copy of it could drift
import recorded from '../../../../kernel/src/lib/interaction/panzoom/recorded-traces.json';
import { ManualClock } from '../clock';
import { FlowClock, FlowMeasurer, FlowOptions, InputPipeline, ViewportState } from '../contracts';
import { createFlowInjector, paneTarget, provideFake } from '../testing-internal';
import type { PointerSample } from '../types';
import { PanZoom } from './pan-zoom';

type Point = readonly [x: number, y: number];
interface Animation {
  duration?: number;
  interpolate?: 'smooth' | 'linear';
}
type Step = { viewport: [x: number, y: number, zoom: number] } & (
  | { wheel: readonly [x: number, y: number, dx: number, dy: number]; mode?: number; ctrl?: true; shift?: true }
  | { down: Point; button?: number }
  | { move: Point }
  | { up: Point }
  | { touch: 'start' | 'move' | 'end'; changed: [id: number, x: number, y: number][] }
  | { dbl: Point; shift?: true }
  | { wait: number }
  | ({ set: Viewport } & Animation)
  | ({ zoomTo: number } & Animation)
  | ({ zoomBy: number } & Animation)
);
interface Trace {
  name: string;
  options?: Partial<PanZoomOptions>;
  steps: Step[];
}
const traces = recorded as unknown as Trace[];

function play({ options = {}, steps }: Trace): Viewport[] {
  const clock = new ManualClock();
  clock.advance(60_000);
  const injector = createFlowInjector(
    { provide: FlowClock, useValue: clock },
    provideFake(FlowMeasurer, { containerRect: () => ({ x: 0, y: 0, width: 800, height: 600 }) }),
  );
  injector
    .get(FlowOptions)
    .connect(Object.fromEntries(Object.entries(options).map(([name, value]) => [name, signal(value)])));
  const state = injector.get(ViewportState);
  state.setSize({ width: 800, height: 600 });
  const pipeline = injector.get(InputPipeline);
  const modifiersOf = (step: Step) => ({ shift: 'shift' in step, control: 'ctrl' in step, alt: false, meta: false });
  const at = ([x, y]: Point, step: Step) => ({
    ...{ client: { x, y }, container: { x, y }, flow: { x, y }, modifiers: modifiersOf(step) },
    ...{ time: clock.now(), target: paneTarget, preventDefault: () => undefined },
  });
  let button = 0;
  const pointer = (type: PointerSample['type'], step: Step, point: Point, finger?: number): void => {
    pipeline.dispatch({
      ...at(point, step),
      kind: 'pointer',
      type,
      pointerId: finger === undefined ? 1 : 10 + finger,
      pointerType: finger === undefined ? 'mouse' : 'touch',
      isPrimary: !finger,
      button: finger === undefined ? button : 0,
      buttons: 1,
      event: new MouseEvent(type),
    });
  };

  return steps.map((step) => {
    if ('wheel' in step) {
      const [x, y, deltaX, deltaY] = step.wheel;
      const event = new WheelEvent('wheel');
      pipeline.dispatch({ ...at([x, y], step), kind: 'wheel', deltaX, deltaY, deltaMode: step.mode ?? 0, event });
    } else if ('down' in step) {
      button = step.button ?? 0;
      pointer('down', step, step.down);
    } else if ('move' in step) pointer('move', step, step.move);
    else if ('up' in step) pointer('up', step, step.up);
    else if ('touch' in step) {
      const type = ({ start: 'down', move: 'move', end: 'up' } as const)[step.touch];
      for (const [id, x, y] of step.changed) pointer(type, step, [x, y], id);
    } else if ('dbl' in step) {
      const [clientX, clientY] = step.dbl;
      const event = new MouseEvent('dblclick', { clientX, clientY, shiftKey: 'shift' in step });
      injector.get(PanZoom).doubleClick({ type: 'double-click', part: paneTarget.part, target: paneTarget, event });
    } else if ('wait' in step) clock.advance(step.wait);
    else {
      const { duration, interpolate } = step;
      const animation = { ...(duration && { duration }), ...(interpolate && { interpolate }) };
      if ('set' in step) void state.setViewport(step.set, animation);
      else if ('zoomTo' in step) void state.zoomTo(step.zoomTo, animation);
      else void state.zoomBy(step.zoomBy, animation);
    }
    return state.viewport();
  });
}

// The tolerances of ADR-0024.
it.each(traces.map((trace) => [trace.name, trace] as const))('replays "%s"', (_name, trace) => {
  const shown = play(trace);
  trace.steps.forEach(({ viewport: [x, y, zoom], ...step }, index) => {
    const viewport = shown[index] ?? { x: NaN, y: NaN, zoom: NaN };
    const where = `step ${index.toString()} ${JSON.stringify(step)}: ${JSON.stringify(viewport)}`;
    expect(Math.abs(viewport.x - x), where).toBeLessThan(1e-6);
    expect(Math.abs(viewport.y - y), where).toBeLessThan(1e-6);
    expect(Math.abs(viewport.zoom - zoom), where).toBeLessThan(1e-9);
  });
});
