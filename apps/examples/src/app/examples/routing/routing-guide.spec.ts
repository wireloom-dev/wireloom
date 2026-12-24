// The samples of docs/guides/plugins/routing.md, used as an application would, against the built packages.
import { Component, signal, type EnvironmentProviders, type Provider } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Wireloom, provideWireloom, type Edge, type Node } from '@wireloom/core';
import { FlowHarness, provideWireloomTesting } from '@wireloom/core/testing';
import { withEdgeRouting } from '@wireloom/routing';
import { RoutedFlow } from '../../../../../docs/src/samples/plugins/routing/around-nodes';
import { routing as inAWorker } from '../../../../../docs/src/samples/plugins/routing/in-a-worker';
import { routing as withOptions } from '../../../../../docs/src/samples/plugins/routing/options';
import { busRouter } from '../../../../../docs/src/samples/plugins/routing/own-router';

@Component({ imports: [Wireloom], template: `<wire-loom [(nodes)]="nodes" [(edges)]="edges" />` })
class Page {
  readonly nodes = signal<Node[]>([
    { id: 'a', position: { x: 0, y: 0 }, data: {} },
    { id: 'b', position: { x: 400, y: 400 }, data: {} },
    { id: 'note', type: 'note', position: { x: 200, y: 200 }, width: 100, height: 40, data: {} },
  ]);
  readonly edges = signal<Edge[]>([{ id: 'ab', source: 'a', target: 'b', type: 'routed' }]);
}

async function pointsWith(provider: Provider | EnvironmentProviders) {
  TestBed.configureTestingModule({ providers: [provideWireloomTesting(), provider] });
  const fixture = TestBed.createComponent(Page);
  await FlowHarness.find(fixture).settle();
  return fixture.componentInstance.edges()[0]?.pathOptions?.points;
}

it('leads an edge around a node', async () => {
  TestBed.configureTestingModule({ providers: [provideWireloomTesting()] });
  const fixture = TestBed.createComponent(RoutedFlow);
  const flow = FlowHarness.find(fixture);
  await flow.settle();
  expect(flow.edge('order-ship').data().pathOptions?.points).toHaveLength(4);
});

it('leads an edge along a bus, and beside it when a node lies on it', async () => {
  const bus = (height: number) => provideWireloom(withEdgeRouting({ routed: busRouter(height) }));
  expect((await pointsWith(bus(100)))?.map(({ y }) => y)).toEqual([100, 100]);
  TestBed.resetTestingModule();
  expect((await pointsWith(bus(220)))?.map(({ y }) => y)).toEqual([280, 280]);
});

it('goes through what it is told not to avoid', async () => {
  // The straight middle, on which the note lies.
  expect((await pointsWith(provideWireloom(withOptions)))?.map(({ y }) => y)).toEqual([220, 220]);
});

// jsdom has no workers. That the real one starts and answers is in e2e/examples/routing.spec.ts.
it('makes a worker when there is an edge to lead', async () => {
  const made: unknown[] = [];
  const postMessage = vi.fn();
  vi.stubGlobal(
    'Worker',
    class {
      readonly postMessage = postMessage;
      readonly terminate = vi.fn();
      readonly addEventListener = vi.fn();
      constructor(...given: unknown[]) {
        made.push(given[1]);
      }
    },
  );
  await pointsWith(provideWireloom(inAWorker));
  expect(made).toEqual([{ type: 'module' }]);
  expect(postMessage).toHaveBeenCalledTimes(1);
  TestBed.resetTestingModule();
  vi.unstubAllGlobals();
});
