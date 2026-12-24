// What the stubs of WP-103 promise until it replaces them. WP-103 deletes this file.
import { runInInjectionContext, signal } from '@angular/core';
import { FlowEvents, ViewportState } from '../../contracts';
import { createFlowInjector, expectNotImplemented } from '../../testing-internal';
import { injectOnViewportChange, injectViewport, injectViewportInitialized } from './index';

const viewport = { x: 1, y: 2, zoom: 3 };

describe('stubs of the viewport', () => {
  it('shows the default viewport or the one of the application', () => {
    const injector = createFlowInjector();
    const state = injector.get(ViewportState);
    const [shown, ready] = runInInjectionContext(
      injector,
      () => [injectViewport(), injectViewportInitialized()] as const,
    );
    expect(shown()).toEqual({ x: 0, y: 0, zoom: 1 });
    expect(ready()).toBe(false);
    expect(state.size()).toEqual({ width: 0, height: 0 });
    const end = state.connect({ value: signal(viewport), write: () => undefined });
    expect(shown()).toBe(viewport);
    end();
    expect(shown()).toEqual({ x: 0, y: 0, zoom: 1 });
    state.attachElement(document.body)();
    state.setSize({ width: 1, height: 1 });
    expect(state.size()).toEqual({ width: 1, height: 1 });
    expectNotImplemented('WP-103', [
      () => state.setViewport(viewport),
      () => state.zoomBy(2),
      () => state.zoomTo(2),
      () => state.setCenter(0, 0),
      () => state.fitBounds({ x: 0, y: 0, width: 1, height: 1 }),
      () => state.panBy({ x: 0, y: 0 }),
      () => state.beginMovement(null),
      () => {
        state.stop();
      },
      () => state.screenToFlowPosition({ x: 0, y: 0 }),
      () => state.flowToScreenPosition({ x: 0, y: 0 }),
      () => {
        state.markInitialized();
      },
    ]);
  });

  it('hears a movement until the caller ends', () => {
    const injector = createFlowInjector();
    const calls: string[] = [];
    runInInjectionContext(injector, () => {
      injectOnViewportChange({
        onStart: () => calls.push('start'),
        onChange: ({ zoom }) => calls.push(`change ${zoom.toString()}`),
        onEnd: () => calls.push('end'),
      });
      injectOnViewportChange({});
    });
    const events = injector.get(FlowEvents);
    for (const name of ['moveStart', 'move', 'moveEnd'] as const) events.emit(name, { event: null, viewport });
    expect(calls).toEqual(['start', 'change 3', 'end']);
  });
});
