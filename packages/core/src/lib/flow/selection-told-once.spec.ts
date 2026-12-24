// Whatever a person does with the selection is one transaction, and `(selectionChange)` tells of it once.
import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { Edge, Node } from '@wireloom/kernel';
import type { FlowSelection } from '@wireloom/primitives';
import { FlowHarness, provideWireloomTesting } from '@wireloom/primitives/testing';
import { Wireloom } from './wireloom';

const node = (id: string, x: number): Node => ({ id, position: { x, y: 0 }, width: 100, height: 40, data: {} });

@Component({
  imports: [Wireloom],
  template: `<wire-loom [(nodes)]="nodes" [(edges)]="edges" (selectionChange)="told.push(ids($event))" />`,
})
class Page {
  readonly nodes = signal([node('a', 0), node('b', 200), node('c', 400)]);
  readonly edges = signal<Edge[]>([{ id: 'ab', source: 'a', target: 'b' }]);
  readonly told: string[] = [];
  readonly ids = ({ nodes, edges }: FlowSelection): string => [...nodes, ...edges].map(({ id }) => id).join();
}

describe('(selectionChange) is told once', () => {
  let flow: FlowHarness;
  let told: string[];
  beforeEach(async () => {
    TestBed.configureTestingModule({ providers: [provideWireloomTesting()] });
    const fixture = TestBed.createComponent(Page);
    flow = FlowHarness.find(fixture);
    await flow.settle();
    ({ told } = fixture.componentInstance);
    told.length = 0;
  });

  it('for a click on a node, on another one, and on an edge', async () => {
    await flow.node('a').click();
    await flow.node('b').click();
    await flow.edge('ab').click();
    expect(told).toEqual(['a', 'b', 'ab']);
  });

  it('for a rectangle that selects other nodes than before, with each node it reaches', async () => {
    await flow.node('a').click();
    told.length = 0;
    await flow.marquee({ x: 190, y: -20 }, { x: 520, y: 60 });
    // Each step changes the selection once, and none takes the old one away first.
    expect(told.at(-1)).toMatch(/^b,c/);
    expect(told).not.toContain('');
    expect(new Set(told).size).toBe(told.length);
  });

  it('for a drag of a node that was not selected', async () => {
    await flow.node('a').click();
    await flow.node('b').drag({ x: 20, y: 20 });
    expect(told).toEqual(['a', 'b']);
  });

  it('for deleting what is selected, with its edges', async () => {
    await flow.node('a').click();
    await flow.press('Backspace');
    expect(told).toEqual(['a', '']);
  });

  it('for a change in several calls, also of nodes and edges, and after what the calls tell', async () => {
    const { selection } = flow.runtime;
    selection.replace({ nodes: ['a'], edges: ['ab'] });
    selection.clear();
    selection.replace({ nodes: ['b'] });
    await flow.runtime.commands.execute('selection.delete');
    told.push('deleted');
    await flow.settle();
    expect(told).toEqual(['deleted']);

    selection.replace({ nodes: ['a'] });
    selection.clear();
    selection.replace({ nodes: ['c'] });
    expect(told).toEqual(['deleted']);
    await flow.settle();
    expect(told).toEqual(['deleted', 'c']);
  });

  it('for the commands that select everything and nothing', async () => {
    await flow.node('a').click();
    void flow.runtime.commands.execute('selection.selectAll');
    await flow.settle();
    void flow.runtime.commands.execute('selection.clear');
    await flow.settle();
    expect(told).toEqual(['a', 'a,b,c,ab', '']);
  });
});
