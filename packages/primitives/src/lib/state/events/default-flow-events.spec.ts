import { computed, runInInjectionContext, signal } from '@angular/core';
import { FlowEvents } from '../../contracts';
import { createFlowInjector } from '../../testing-internal';
import { injectFlowEvent } from './index';

describe('DefaultFlowEvents', () => {
  it('calls the handlers of a channel in order until they end', () => {
    const injector = createFlowInjector();
    const events = injector.get(FlowEvents);
    const calls: string[] = [];
    const handler = () => calls.push('same');
    expect(events.handlers('nodesInitialized')).toBe(0);
    const end = events.on('nodesInitialized', handler);
    events.on('nodesInitialized', handler);
    runInInjectionContext(injector, () => {
      injectFlowEvent('nodesInitialized', () => calls.push('injected'));
    });
    events.emit('nodesInitialized', undefined);
    expect(calls).toEqual(['same', 'same', 'injected']);
    expect(events.handlers('nodesInitialized')).toBe(3);
    end();
    events.emit('nodesInitialized', undefined);
    expect(calls).toHaveLength(5);
    events.emit('init', undefined as never);
  });

  it('does not make the emitter depend on what a handler reads', () => {
    const events = createFlowInjector().get(FlowEvents);
    const read = signal(0);
    events.on('nodesInitialized', () => read());
    let runs = 0;
    const emitting = computed(() => {
      events.emit('nodesInitialized', undefined);
      return ++runs;
    });
    emitting();
    read.set(1);
    expect(emitting()).toBe(1);
  });
});
