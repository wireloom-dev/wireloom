// The testing entry point, used as an application uses it: against the built packages, with nothing else of
// the library, on pages of this application.
import type { Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FlowHarness, provideWireloomTesting } from '@wireloom/core/testing';
import EdgesGeneral from './generic-tests/edges/general/general';
import NodesGeneral from './generic-tests/nodes/general/general';

function open<Page>(page: Type<Page>) {
  TestBed.configureTestingModule({ providers: [provideWireloomTesting()] });
  const fixture = TestBed.createComponent(page);
  return { page: fixture.componentInstance, flow: FlowHarness.find(fixture) };
}

it('FlowHarness connects two nodes, selects with a rectangle and moves the view', async () => {
  const { page, flow } = open(NodesGeneral);
  await flow.connect({ source: 'Node-3', target: 'Node-4' });
  expect(page.edges().at(-1)).toMatchObject({ id: 'test-edge-1', source: 'Node-3', target: 'Node-4' });
  await flow.marquee({ x: -110, y: 90 }, { x: 260, y: 150 });
  expect(flow.nodes().flatMap((node) => (node.isSelected() ? [node.id] : []))).toEqual(['Node-2', 'Node-3']);
  const { x, y } = flow.viewport();
  await flow.pan({ x: 20, y: 10 });
  expect(flow.viewport()).toMatchObject({ x: x + 20, y: y + 10 });
});

it('NodeHarness drags a node, by its drag handle if it has one, and not one that is fixed', async () => {
  const { page, flow } = open(NodesGeneral);
  for (const id of ['Node-1', 'drag-handle', 'notDraggable']) await flow.node(id).drag({ x: 30, y: 10 });
  const positions = page.nodes().filter(({ id }) => ['Node-1', 'drag-handle', 'notDraggable'].includes(id));
  expect(positions.map(({ position }) => position)).toEqual([
    { x: 30, y: 10 },
    { x: 230, y: 10 },
    { x: 0, y: 400 },
  ]);
});

it('EdgeHarness selects an edge, unless it cannot be selected', async () => {
  const { flow } = open(EdgesGeneral);
  await flow.edge('animated-edge').click();
  expect(flow.edge('animated-edge').isSelected()).toBe(true);
  await flow.edge('not-selectable-edge').click();
  expect(flow.edge('not-selectable-edge').isSelected()).toBe(false);
});

it('HandleHarness does not connect a node that is not connectable', async () => {
  const { page, flow } = open(NodesGeneral);
  const before = page.edges();
  const handle = flow.node('notConnectable').handle('target');
  expect(handle.isConnectable()).toBe(false);
  await flow.node('Node-1').handle('source').connectTo(handle);
  expect(page.edges()).toEqual(before);
});
