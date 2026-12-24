import type { Provider } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { LinearIndex, provideWireloom, withSpatialIndex } from '@wireloom/core';
import { FlowHarness, provideWireloomTesting } from '@wireloom/primitives/testing';
import { Large } from './large-page.test-d';
import { dynamicRTree, hierarchicalGrid, packedRTree } from './public-api';

/* The indexes in a flow, switched on as an application does it, next to a flow with the reference (US-420-01). */

async function open(providers: Provider[]) {
  TestBed.resetTestingModule();
  TestBed.configureTestingModule({ providers: [provideWireloomTesting(), ...providers] });
  const fixture = TestBed.createComponent(Large);
  const flow = FlowHarness.find(fixture);
  await flow.settle();
  return { flow, page: fixture.componentInstance };
}

/** Pans, selects, drags, deletes and adds, and writes down what the flow answers after each of them. */
async function use(providers: Provider[]): Promise<unknown[]> {
  const { flow, page } = await open(providers);
  const { spatial, nodes } = flow.runtime;
  const seen: unknown[] = [];
  const look = (): void => {
    const point = { x: 640, y: 230 };
    seen.push({
      nodes: spatial.visibleNodeIds(),
      edges: spatial.visibleEdgeIds(),
      inside: spatial.nodesIn({ x: 0, y: 0, width: 900, height: 500 }),
      at: spatial.nodesAt(point),
      handles: spatial.handlesNear(point, 200),
      lines: spatial.edgesAt({ x: 520, y: 100 }, 30),
      selected: nodes.selectedIds(),
    });
  };
  look();
  await flow.node('x8').drag({ x: 130, y: 77 });
  look();
  await flow.node('x').drag({ x: 60, y: -40 });
  look();
  await flow.pan({ x: -1100, y: -100 });
  look();
  await flow.zoom(0.5);
  look();
  page.nodes.update((all) => all.filter(({ id }) => !id.endsWith('3')));
  await flow.settle();
  look();
  page.nodes.update((all) => [...all, { id: 'new', position: { x: 600, y: 200 }, width: 90, height: 90, data: {} }]);
  await flow.settle();
  look();
  return seen;
}

const factories = [
  ['packedRTree', packedRTree],
  ['dynamicRTree', dynamicRTree],
  ['hierarchicalGrid', hierarchicalGrid],
] as const;

describe.each(factories)('a flow with %s', (_, factory) => {
  it('shows, finds and selects what a flow with the reference does', async () => {
    const actual = await use([provideWireloom(withSpatialIndex(factory))]);
    const expected = await use([provideWireloom(withSpatialIndex(() => new LinearIndex()))]);
    expect(actual).toEqual(expected);
    const [first] = expected as [{ nodes: string[]; edges: string[]; at: string[]; handles: unknown[] }];
    expect(first.nodes.length).toBeGreaterThan(10);
    expect(first.nodes.length).toBeLessThan(100);
    expect([first.edges.length, first.at.length, first.handles.length]).not.toContain(0);
    // Two large flows in jsdom: 1 s alone, more than 5 s beside other builds. It is no test of speed.
  }, 20_000);
});
