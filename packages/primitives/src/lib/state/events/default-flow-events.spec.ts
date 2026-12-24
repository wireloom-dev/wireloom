import { Component, ErrorHandler, computed, runInInjectionContext, signal, viewChild } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { NodeChangeset } from '@wireloom/kernel';
import { FlowEvents } from '../../contracts';
import { WlFlow } from '../../flow';
import { createFlowInjector, render } from '../../testing-internal';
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

  it('reports a handler that throws and goes on with the others', () => {
    const errors: unknown[] = [];
    TestBed.configureTestingModule({
      providers: [{ provide: ErrorHandler, useValue: { handleError: (error: unknown) => errors.push(error) } }],
    });
    const events = createFlowInjector().get(FlowEvents);
    const calls: string[] = [];
    events.on('nodesInitialized', () => {
      throw new Error('A bug of the application.');
    });
    events.on('nodesInitialized', () => calls.push('second'));
    events.emit('nodesInitialized', undefined);
    expect(calls).toEqual(['second']);
    expect(errors).toEqual([new Error('A bug of the application.')]);
  });

  it('gives an output and a child the same payloads in the same order', async () => {
    const heard: [string, unknown][] = [];
    @Component({ selector: 'app-child', template: '' })
    class Child {
      constructor() {
        injectFlowEvent('nodeChanges', (payload) => heard.push(['child', payload]));
        injectFlowEvent('paneClick', (payload) => heard.push(['child', payload]));
      }
    }
    @Component({
      imports: [Child, WlFlow],
      template: `
        <div wlFlow (nodeChanges)="hear($event)" (paneClick)="hear($event)">
          @if (shown()) {
            <app-child />
          }
        </div>
      `,
    })
    class Page {
      readonly shown = signal(true);
      readonly events = viewChild.required(WlFlow, { read: FlowEvents });
      hear(payload: unknown): void {
        heard.push(['output', payload]);
      }
    }
    const { component, fixture } = await render(Page);
    const changes = new NodeChangeset([]);
    const click = new MouseEvent('click');
    component.events().emit('nodeChanges', changes);
    component.events().emit('paneClick', click);
    expect(heard).toEqual([
      ['output', changes],
      ['child', changes],
      ['output', click],
      ['child', click],
    ]);
    component.shown.set(false);
    await fixture.whenStable();
    component.events().emit('paneClick', click);
    expect(heard).toHaveLength(5);
  });
});
