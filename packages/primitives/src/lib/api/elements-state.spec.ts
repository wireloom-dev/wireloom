import { Component, Injectable, inject, isSignal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { NodeChangeset, positionChange, removeChange, selectionChange, type Edge, type Node } from '@wireloom/kernel';
import { WlFlow } from '@wireloom/primitives';
import { FlowHarness, provideWireloomTesting } from '@wireloom/primitives/testing';
import { Arrays, Canvas, row } from './flow-page.test-d';
import { edgesState, nodesState } from './index';

describe('nodesState and edgesState', () => {
  it('are writable signals, without a flow', () => {
    const { nodes: initial, edges: links } = row();
    const nodes = nodesState(initial);
    const edges = edgesState(links);
    expect([isSignal(nodes), isSignal(edges)]).toEqual([true, true]);
    expect(nodes()).toBe(initial);
    expect(edges()).toBe(links);
    nodes.set([]);
    edges.update((list) => [...list, { id: 'bc', source: 'b', target: 'c' }]);
    expect([nodes().length, edges().length]).toEqual([0, 2]);
    expect([nodesState()(), edgesState()()]).toEqual([[], []]);
  });

  it('apply a changeset or a list, and keep what it does not touch', () => {
    const nodes = nodesState(row().nodes);
    const edges = edgesState(row().edges);
    const [a, b, c] = nodes();
    nodes.apply(new NodeChangeset([positionChange('b', { x: 1, y: 2 })]));
    expect(nodes()).toEqual([a, { ...b, position: { x: 1, y: 2 } }, c]);
    expect([nodes()[0] === a, nodes()[1] === b, nodes()[2] === c]).toEqual([true, false, true]);
    nodes.apply([removeChange('a')]);
    expect(nodes()).toHaveLength(2);
    edges.apply([selectionChange('ab', true)]);
    expect(edges()).toEqual([{ ...row().edges[0], selected: true }]);
  });
});

/** The application of the documentation: the arrays are in a service that knows no flow. */
@Injectable({ providedIn: 'root' })
class Store {
  readonly nodes = nodesState(row().nodes);
  readonly edges = edgesState(row().edges);
}

@Component({
  imports: [Arrays, Canvas, WlFlow],
  template: `
    <div
      wlFlow
      appArrays
      controlled
      [nodes]="store.nodes()"
      [edges]="store.edges()"
      (nodeChanges)="store.nodes.apply($event)"
      (edgeChanges)="store.edges.apply($event)"
    >
      <app-canvas />
    </div>
  `,
})
class Controlled {
  protected readonly store = inject(Store);
  readonly result = () => [this.store.nodes(), this.store.edges()];
}

@Component({
  imports: [Arrays, Canvas, WlFlow],
  template: `
    <div wlFlow appArrays [(nodes)]="nodes" [(edges)]="edges">
      <app-canvas />
    </div>
  `,
})
class TwoWay {
  protected nodes: Node[] | undefined = row().nodes;
  protected edges: Edge[] | undefined = row().edges;
  readonly result = () => [this.nodes, this.edges];
}

it('ends with the arrays of the two-way binding after a drag, a selection and a delete', async () => {
  TestBed.configureTestingModule({ providers: [provideWireloomTesting()] });
  const results: unknown[] = [];
  for (const page of [Controlled, TwoWay]) {
    const fixture = TestBed.createComponent<Controlled | TwoWay>(page);
    const flow = FlowHarness.find(fixture);
    const states: unknown[] = [];
    const remember = () => states.push(structuredClone(fixture.componentInstance.result()));
    await flow.node('a').drag({ x: 40, y: 30 });
    remember();
    await flow.node('b').click();
    remember();
    await flow.press('Backspace');
    remember();
    results.push(states);
    const [nodes, edges] = fixture.componentInstance.result();
    expect(nodes).toMatchObject([{ id: 'a', position: { x: 40, y: 30 } }, { id: 'c' }]);
    expect(edges).toEqual([]);
    fixture.destroy();
  }
  expect(results[0]).toEqual(results[1]);
});
