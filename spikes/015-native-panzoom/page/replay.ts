/**
 * Replays a trace on a fresh pane, either through upstream `XYPanZoom` or through the prototype, with the
 * same DOM events. The test drives the fake clock between the steps. Upstream runs here for tests only.
 */
import { signal } from '@angular/core';
import { PanOnScrollMode, XYPanZoom } from '../../../tools/oracle/node_modules/@xyflow/system';
import { browserClock } from '../engine/clock';
import { attach } from '../engine/dom';
import { createPanZoom, defaultOptions, type PanZoomOptions, type TransitionOptions } from '../engine/panzoom';
import type { Viewport } from '../math/viewport';
import { traces, type Finger, type Step, type Trace } from './traces';

interface Side {
  read(): Viewport;
  set(viewport: Viewport, options: TransitionOptions): Promise<boolean>;
  zoomTo(zoom: number, options: TransitionOptions): Promise<boolean>;
  zoomBy(factor: number, options: TransitionOptions): Promise<boolean>;
}

const SIZE: [number, number] = [800, 600];

function upstream(element: HTMLElement, options: PanZoomOptions, initial: Viewport): Side {
  const panZoom = XYPanZoom({
    domNode: element,
    minZoom: options.minZoom,
    maxZoom: options.maxZoom,
    translateExtent: options.translateExtent as [[number, number], [number, number]],
    viewport: initial,
    onDraggingChange: () => undefined,
  });
  panZoom.update({
    ...options,
    panOnDrag: options.panOnDrag as boolean | number[],
    panOnScrollMode: options.panOnScrollMode as PanOnScrollMode,
    noWheelClassName: 'nowheel',
    noPanClassName: 'nopan',
    lib: 'angular',
    userSelectionActive: false,
    connectionInProgress: false,
    onTransformChange: () => undefined,
  });
  // Upstream declares its options without `undefined`; an absent value means the same to it.
  const theirs = (transition: TransitionOptions) => transition as { duration: number };
  return {
    read: () => panZoom.getViewport(),
    set: (viewport, transition) => panZoom.setViewport(viewport, theirs(transition)),
    zoomTo: (zoom, transition) => panZoom.scaleTo(zoom, theirs(transition)),
    zoomBy: (factor, transition) => panZoom.scaleBy(factor, theirs(transition)),
  };
}

function ours(element: HTMLElement, options: PanZoomOptions, initial: Viewport): Side {
  const viewport = signal(initial);
  const panZoom = createPanZoom({ viewport, size: () => SIZE, options: () => options, clock: browserClock });
  attach(element, panZoom);
  panZoom.init(initial);
  return {
    read: () => viewport(),
    set: (to, transition) => panZoom.setViewport(to, transition),
    zoomTo: (zoom, transition) => panZoom.zoomTo(zoom, transition),
    zoomBy: (factor, transition) => panZoom.zoomBy(factor, transition),
  };
}

function dispatch(element: HTMLElement, step: Exclude<Step, { wait: number }>, side: Side, settled: (p: Promise<boolean>) => void) {
  const at = ([x, y]: readonly [number, number]) => ({
    clientX: x,
    clientY: y,
    bubbles: true,
    cancelable: true,
    view: window,
  });
  const send = (event: Event) => element.dispatchEvent(event);
  if ('wheel' in step) {
    const [x, y, deltaX, deltaY] = step.wheel;
    const extra = { deltaX, deltaY, deltaMode: step.mode ?? 0, ctrlKey: !!step.ctrl, shiftKey: !!step.shift };
    send(new WheelEvent('wheel', { ...at([x, y]), ...extra }));
  } else if ('down' in step) {
    send(new MouseEvent('mousedown', { ...at(step.down), button: step.button ?? 0 }));
  } else if ('move' in step) {
    send(new MouseEvent('mousemove', at(step.move)));
  } else if ('up' in step) {
    send(new MouseEvent('mouseup', at(step.up)));
  } else if ('dbl' in step) {
    send(new MouseEvent('dblclick', { ...at(step.dbl), shiftKey: !!step.shift }));
  } else if ('touch' in step) {
    // Plain events with touch lists: `new Touch()` does not exist in every engine.
    const list = (fingers: Finger[]) => fingers.map(([identifier, clientX, clientY]) => ({ identifier, clientX, clientY }));
    const event = new Event(`touch${step.touch}`, { bubbles: true, cancelable: true });
    Object.defineProperties(event, {
      touches: { value: list(step.all) },
      changedTouches: { value: list(step.changed) },
      ctrlKey: { value: false },
      view: { value: window },
    });
    send(event);
  } else {
    const transition = { duration: step.duration, interpolate: step.interpolate };
    if ('set' in step) settled(side.set(step.set, transition));
    else if ('zoomTo' in step) settled(side.zoomTo(step.zoomTo, transition));
    else settled(side.zoomBy(step.zoomBy, transition));
  }
}

export function installReplay(): void {
  // d3-zoom only listens for touches on a touch device.
  Object.defineProperty(navigator, 'maxTouchPoints', { get: () => 5, configurable: true });
  let element: HTMLElement;
  let side: Side;
  let trace: Trace;
  const results: string[] = [];

  Object.assign(window, {
    replay: {
      setup(name: 'upstream' | 'ours', index: number): void {
        const found = traces[index];
        if (!found) throw new Error(`no trace ${index}`);
        trace = found;
        element = document.body.appendChild(document.createElement('div'));
        element.style.cssText = `position:fixed;left:0;top:0;width:${SIZE[0]}px;height:${SIZE[1]}px`;
        const options = { ...defaultOptions, mac: navigator.userAgent.includes('Mac'), ...trace.options };
        const initial = trace.initial ?? { x: 0, y: 0, zoom: 1 };
        side = (name === 'ours' ? ours : upstream)(element, options, initial);
      },
      apply(index: number): void {
        const step = trace.steps[index];
        if (!step || 'wait' in step) return;
        dispatch(element, step, side, (promise) => void promise.then((ok) => results.push(`step ${index}: ${ok}`)));
      },
      read: () => side.read(),
      results: () => [...results].sort(),
    },
  });
}
