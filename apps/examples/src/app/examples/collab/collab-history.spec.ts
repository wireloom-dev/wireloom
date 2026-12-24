// The collaboration together with the real undo and redo, which its package does not know.
import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { LocalAwareness, WlCollab } from '@wireloom/collab';
import { Wireloom, type Edge, type Node } from '@wireloom/core';
import { FlowHarness, provideWireloomTesting } from '@wireloom/core/testing';
import { WlHistory } from '@wireloom/plugins/history';
import { Doc, Map as YMap } from 'yjs';
import { connect } from './local-network';

@Component({
  imports: [WlCollab, WlHistory, Wireloom],
  template: `<wire-loom wlHistory [wlCollab]="doc" [(nodes)]="nodes" [(edges)]="edges" />`,
})
class Editor {
  readonly doc = new Doc();
  readonly awareness = new LocalAwareness(this.doc.clientID);
  readonly nodes = signal<Node[]>([
    { id: 'a', position: { x: 0, y: 0 }, data: { label: 'A' } },
    { id: 'b', position: { x: 300, y: 0 }, data: { label: 'B' } },
    { id: 'c', position: { x: 0, y: 300 }, data: { label: 'C' } },
  ]);
  readonly edges = signal<Edge[]>([{ id: 'ab', source: 'a', target: 'b' }]);
}

async function open() {
  const fixture = TestBed.createComponent(Editor);
  const flow = FlowHarness.find(fixture);
  await flow.settle();
  const history = fixture.debugElement.query(By.directive(WlHistory)).injector.get(WlHistory);
  const page = fixture.componentInstance;
  const node = (id: string) => page.nodes().find((each) => each.id === id);
  /** The diagram without what belongs to this person alone. */
  const diagram = () => [
    page.nodes().map(({ id, position, data }) => ({ id, position, data })),
    page.edges().map(({ id, source, target }) => ({ id, source, target })),
  ];
  return { page, flow, history, node, diagram, shared: page.doc.getMap<YMap<unknown>>('wireloom') };
}

async function two() {
  TestBed.configureTestingModule({ providers: [provideWireloomTesting()] });
  const [ada, ben] = [await open(), await open()];
  const disconnect = connect(ada.page, ben.page);
  await ada.flow.settle();
  await ben.flow.settle();
  return { ada, ben, disconnect };
}

it('takes back my own last edit and no edit of anybody else', async () => {
  const { ada, ben } = await two();
  // Neither the start nor what somebody else does is a step of mine.
  expect(ada.history.canUndo()).toBe(false);
  await ben.flow.node('b').drag({ x: 0, y: 30 });
  await ada.flow.settle();
  expect(ada.history.canUndo()).toBe(false);
  await ada.flow.node('a').drag({ x: 50, y: 0 });
  await ben.flow.node('b').drag({ x: 0, y: 30 });
  ada.history.undo();
  await ben.flow.settle();
  for (const { node } of [ada, ben]) {
    expect(node('a')?.position).toEqual({ x: 0, y: 0 });
    expect(node('b')?.position).toEqual({ x: 300, y: 60 });
  }
  expect(ada.history.canUndo()).toBe(false);
  ada.history.redo();
  await ben.flow.settle();
  expect(ben.node('a')?.position).toEqual({ x: 50, y: 0 });
  expect(ben.diagram()).toEqual(ada.diagram());
});

it('leaves what somebody else has written since, and takes back the rest', async () => {
  const { ada, ben } = await two();
  ada.flow.runtime.nodes.updateNodeData('a', { label: 'Ada', note: 'Ada' });
  await ben.flow.settle();
  ben.flow.runtime.nodes.updateNodeData('a', { label: 'Ben' });
  await ada.flow.settle();
  ada.history.undo();
  await ben.flow.settle();
  expect(ada.node('a')?.data).toEqual({ label: 'Ben' });
  expect(ben.node('a')?.data).toEqual({ label: 'Ben' });
});

it('does nothing to a node somebody else has deleted', async () => {
  const { ada, ben } = await two();
  await ada.flow.node('a').drag({ x: 50, y: 0 });
  await ben.flow.node('a').delete();
  await ada.flow.settle();
  ada.history.undo();
  await ada.flow.settle();
  expect(ada.node('a')).toBeUndefined();
  expect(ada.shared.has('n:a')).toBe(false);
  expect(ben.diagram()).toEqual(ada.diagram());
});

it('brings back what I have deleted, and an edge as soon as both of its nodes are there', async () => {
  const { ada, ben, disconnect } = await two();
  disconnect();
  await ada.flow.node('a').delete();
  ben.flow.runtime.edges.addEdges({ id: 'ca', source: 'c', target: 'a' });
  connect(ada.page, ben.page);
  await ada.flow.settle();
  await ben.flow.settle();
  expect(ben.page.edges()).toEqual([]);
  ada.history.undo();
  await ada.flow.settle();
  await ben.flow.settle();
  expect(
    ada.page
      .edges()
      .map(({ id }) => id)
      .sort(),
  ).toEqual(['ab', 'ca']);
  expect(ada.page.nodes()).toHaveLength(3);
  expect(ben.diagram()).toEqual(ada.diagram());
});
