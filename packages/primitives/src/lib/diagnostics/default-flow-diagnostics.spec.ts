import { DestroyRef, ElementRef, Injector, runInInjectionContext, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { errorMessages } from '@wireloom/kernel';
import { EdgesState, FlowDiagnostics, FlowEvents, FlowOptions, FlowTransactions, NodesState } from '../contracts';
import { FakeEdgesState, FakeNodesState, createFlowInjector, fake, gridNodes } from '../testing-internal';
import type { FlowErrorEvent } from '../types';
import { startDiagnostics } from './start-diagnostics';

function setup() {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);
  const injector = createFlowInjector(
    { provide: NodesState, useClass: FakeNodesState },
    { provide: EdgesState, useClass: FakeEdgesState },
  );
  const events = injector.get(FlowEvents);
  const errors: FlowErrorEvent[] = [];
  events.on('flowError', (error) => errors.push(error));
  return { injector, events, errors, warn, log, diagnostics: injector.get(FlowDiagnostics) };
}

describe('DefaultFlowDiagnostics', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('reports each problem once, to the output and to the console', () => {
    const { diagnostics, errors, warn } = setup();
    const message = errorMessages.error003('task');
    diagnostics.report('003', message);
    diagnostics.report('003', message);
    diagnostics.report('003', errorMessages.error003('note'));
    expect(errors).toEqual([
      { code: '003', message: 'Node type "task" not found. Using fallback type "default".' },
      { code: '003', message: 'Node type "note" not found. Using fallback type "default".' },
    ]);
    expect(warn.mock.calls).toEqual(errors.map(({ code, message: text }) => [`[Wireloom] ${code}: ${text}`]));
  });

  it('leaves the console alone when the application listens with injectFlowEvent', () => {
    const { diagnostics, errors, events, warn } = setup();
    // Next to the handler that stands for the output of the flow.
    events.on('flowError', () => undefined);
    diagnostics.report('005', errorMessages.error005());
    expect(errors).toHaveLength(1);
    expect(warn).not.toHaveBeenCalled();
  });

  it('logs every transaction with debug, and nothing without', () => {
    const { injector, log } = setup();
    injector.get(NodesState).setNodes(gridNodes(1));
    const debug = signal(false);
    injector.get(FlowOptions).connect({ debug });
    const transactions = injector.get(FlowTransactions);
    const nodeChanges = [{ id: 'n0', type: 'select', selected: true }] as const;
    transactions.commit({ nodeChanges }, { label: 'Select' });
    expect(log).not.toHaveBeenCalled();
    debug.set(true);
    transactions.commit(
      { nodeChanges: [{ id: 'n0', type: 'select', selected: false }] },
      { origin: 'agent', label: 'Clear' },
    );
    transactions.commit({ nodeChanges });
    expect(log.mock.calls).toEqual([
      ['[Wireloom] transaction by agent: Clear', [{ id: 'n0', type: 'select', selected: false }], []],
      ['[Wireloom] transaction by api: -', nodeChanges, []],
    ]);
  });

  it('reports again for the next flow, and never judges a DOM without layout', () => {
    const { injector, diagnostics, errors } = setup();
    const run = Injector.create({
      parent: injector,
      providers: [{ provide: ElementRef, useValue: new ElementRef(document.createElement('div')) }],
    }) as Injector & { destroy(): void };
    runInInjectionContext(run, startDiagnostics);
    TestBed.tick();
    expect(errors).toEqual([]);
    diagnostics.report('005', 'Again.');
    run.destroy();
    diagnostics.report('005', 'Again.');
    expect(errors).toHaveLength(2);
  });

  it('may be replaced', () => {
    const run = Injector.create({
      parent: TestBed.inject(Injector),
      providers: [
        { provide: ElementRef, useValue: new ElementRef(document.createElement('div')) },
        { provide: FlowDiagnostics, useValue: fake(FlowDiagnostics) },
      ],
    }) as Injector & { destroy(): void };
    runInInjectionContext(run, startDiagnostics);
    expect(run.get(DestroyRef).destroyed).toBe(false);
    expect(() => {
      run.destroy();
    }).not.toThrow();
  });
});
