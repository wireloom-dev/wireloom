import { Injector, runInInjectionContext, signal } from '@angular/core';
import type { Edge } from '@wireloom/kernel';
import { EdgesState, FlowClock, FlowEvents, InputPipeline } from '../contracts';
import { SampleDriver, createFlowInjector, targetOf } from '../testing-internal';
import type { FlowEventName } from '../types';
import { startEdgeEvents } from './edge-events';

const names = [
  'edgeClick',
  'edgeDoubleClick',
  'edgeContextMenu',
  'edgeMouseEnter',
  'edgeMouseMove',
  'edgeMouseLeave',
] as const satisfies readonly FlowEventName[];

function setup() {
  const injector = createFlowInjector();
  const run = Injector.create({ parent: injector, providers: [] });
  runInInjectionContext(run, startEdgeEvents);
  const edges = injector.get(EdgesState);
  const list: Edge[] = [{ id: 'e', source: 'a', target: 'b', data: { n: 1 } }];
  edges.connectArray({ value: signal(list), initial: signal(undefined), write: () => undefined }).sync();
  const log: [string, string, unknown][] = [];
  for (const name of names) {
    injector.get(FlowEvents).on(name, ({ event, edge }) => log.push([name, edge.id, event.type]));
  }
  const driver = new SampleDriver(injector.get(InputPipeline), injector.get(FlowClock));
  return {
    driver,
    log,
    end: () => {
      run.destroy();
    },
  };
}
const edge = targetOf({ kind: 'edge', id: 'e' });
const taken = (log: [string, string, unknown][]) => log.splice(0).map(([name, id]) => `${name} ${id}`);

describe('the outputs about edges', () => {
  it('come from the notifications of the pipeline, with the native event and the edge', () => {
    const { driver, log } = setup();
    driver.move({ x: 5, y: 5 }, edge);
    expect(taken(log)).toEqual(['edgeMouseEnter e', 'edgeMouseMove e']);
    driver.move({ x: 6, y: 5 }, edge);
    expect(log[0]?.[2]).toMatch(/move/);
    expect(taken(log)).toEqual(['edgeMouseMove e']);
    driver.down({ x: 6, y: 5 }, edge);
    driver.up();
    expect(taken(log)).toContain('edgeClick e');
    driver.move({ x: 90, y: 90 }, targetOf({ kind: 'pane' }));
    expect(taken(log)).toEqual(['edgeMouseLeave e']);
  });

  it('say nothing about an edge that is gone, and end with the flow', () => {
    const { driver, log, end } = setup();
    driver.move({ x: 5, y: 5 }, targetOf({ kind: 'edge', id: 'gone' }));
    expect(log).toEqual([]);
    end();
    driver.move({ x: 6, y: 5 }, edge);
    expect(log).toEqual([]);
  });
});
