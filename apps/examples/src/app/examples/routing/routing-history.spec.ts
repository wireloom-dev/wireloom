// Routing together with the real undo and redo, which the package of the routing does not know.
import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { Wireloom, provideWireloom, type Edge, type Node } from '@wireloom/core';
import { FlowHarness, provideWireloomTesting } from '@wireloom/core/testing';
import { WlHistory } from '@wireloom/plugins/history';
import { orthogonalRouter, withEdgeRouting } from '@wireloom/routing';

const node = (id: string, x: number, y: number): Node => ({ id, position: { x, y }, data: {} });
const start = {
  nodes: [node('a', 0, 0), node('b', 0, 400), node('between', 400, 200)],
  edges: [{ id: 'ab', source: 'a', target: 'b', type: 'routed' }],
};

@Component({ imports: [WlHistory, Wireloom], template: `<wire-loom wlHistory [(nodes)]="nodes" [(edges)]="edges" />` })
class Bound {
  readonly nodes = signal<Node[]>(start.nodes);
  readonly edges = signal<Edge[]>(start.edges);
}

async function open() {
  TestBed.configureTestingModule({
    providers: [provideWireloomTesting(), provideWireloom(withEdgeRouting({ routed: orthogonalRouter() }))],
  });
  const fixture = TestBed.createComponent(Bound);
  const flow = FlowHarness.find(fixture);
  await flow.settle();
  const history = fixture.debugElement.query(By.directive(WlHistory)).injector.get(WlHistory);
  const points = () => fixture.componentInstance.edges()[0]?.pathOptions?.points;
  const place = () => flow.node('between').position();
  return { page: fixture.componentInstance, flow, history, points, place };
}

it('undo and redo bring the way back with the node, in one step', async () => {
  const { flow, history, points, place } = await open();
  // The first ways are no step.
  expect(points()).toEqual([]);
  expect(history.canUndo()).toBe(false);

  await flow.node('between').dragTo({ x: 0, y: 200 });
  const around = points();
  expect(around).toHaveLength(4);

  history.undo();
  await flow.settle();
  expect(place()).toEqual({ x: 400, y: 200 });
  expect(points()).toEqual([]);
  expect([history.canUndo(), history.canRedo()]).toEqual([false, true]);

  history.redo();
  await flow.settle();
  expect(place()).toEqual({ x: 0, y: 200 });
  expect(points()).toEqual(around);
  expect([history.canUndo(), history.canRedo()]).toEqual([true, false]);
});

it('adds no step when an array of the application leads an edge another way, and keeps what can be redone', async () => {
  const { page, flow, history, points } = await open();
  await flow.node('between').dragTo({ x: 400, y: 250 });
  history.undo();
  await flow.settle();
  page.nodes.update((all) => [...all, node('new', 0, 200)]);
  await flow.settle();
  expect(points()).toHaveLength(4);
  expect([history.canUndo(), history.canRedo()]).toEqual([false, true]);
});
