import { Component, signal, viewChild, type WritableSignal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { DeclaredEdge, DeclaredFlow, DeclaredNode } from '../angular/directive-source';
import type { XY } from '../store/model';

interface Task {
  readonly id: string;
  readonly position: WritableSignal<XY>;
  readonly selected: WritableSignal<boolean>;
}

const task = (id: string, x: number): Task => ({ id, position: signal({ x, y: 0 }), selected: signal(false) });

// Edges come first, as in the example of ADR-0016: they are declared before the nodes exist.
@Component({
  imports: [DeclaredFlow, DeclaredNode, DeclaredEdge],
  template: `
    <div appFlow>
      @if (shown()) {
        @for (link of links(); track link.id) {
          <div appEdge #edge="appEdge" [id]="link.id" [source]="link.from" [target]="link.to">{{ edge.path() }}</div>
        }
        @for (item of tasks(); track item) {
          <div appNode [id]="item.id" [(position)]="item.position" [(selected)]="item.selected"></div>
        }
      }
    </div>
  `,
})
class Board {
  readonly flow = viewChild.required(DeclaredFlow);
  readonly shown = signal(true);
  readonly links = signal([{ id: 'ab', from: 'a', to: 'b' }]);
  readonly tasks = signal([task('a', 0), task('b', 500)]);
}

async function board() {
  const fixture = TestBed.createComponent(Board);
  await fixture.whenStable();
  const parent = fixture.componentInstance;
  const flow = parent.flow();
  const text = (): string => (fixture.nativeElement as HTMLElement).textContent.trim();
  const first = (): Task => parent.tasks()[0] as Task;
  return { fixture, parent, flow, store: flow.store, text, first };
}

const x = (flow: DeclaredFlow, id: string): number | undefined => flow.store.node(id)?.position.x;

describe('the directive source', () => {
  it('defines entities from the template, edges before their nodes', async () => {
    const { store, text } = await board();
    expect(store.nodeIds()).toEqual(['a', 'b']);
    expect(text()).toBe('M75,40L575,0');
  });

  it('applies a change by setting the model: two-way for the application, readable at once', async () => {
    const { fixture, store, flow, text, first } = await board();
    store.move([['a', { x: 10, y: 0 }]]);
    expect([x(flow, 'a'), first().position().x]).toEqual([10, 10]);
    await fixture.whenStable();
    expect(text()).toBe('M85,40L575,0');
  });

  it('sees an application write when the binding delivers it, and tells the indexes', async () => {
    const { fixture, store, flow, first } = await board();
    store.indexes.drainDirty();
    first().position.set({ x: 30, y: 0 });
    first().selected.set(true);
    expect(x(flow, 'a')).toBe(0);
    await fixture.whenStable();
    expect(x(flow, 'a')).toBe(30);
    expect(store.indexes.drainDirty()).toEqual(['a']);
    expect(store.indexes.selectedNodeIds()).toEqual(['a']);
  });

  it('keeps the first of a duplicate id, reports it, and hands over when the first goes', async () => {
    const { fixture, parent, flow } = await board();
    parent.tasks.update((tasks) => [...tasks, task('a', 900)]);
    await fixture.whenStable();
    expect([flow.duplicateIds(), x(flow, 'a'), flow.store.nodeIds()]).toEqual([['a'], 0, ['a', 'b']]);
    parent.tasks.update((tasks) => tasks.slice(1));
    await fixture.whenStable();
    expect([flow.duplicateIds(), x(flow, 'a')]).toEqual([[], 900]);
  });

  it('survives a replacement under the same id', async () => {
    const { fixture, parent, flow, text } = await board();
    flow.lifecycle.length = 0;
    parent.tasks.update((tasks) => [task('a', 60), tasks[1] as Task]);
    await fixture.whenStable();
    process.stdout.write(`\n[replacement, track by object] ${flow.lifecycle.join(', ')}\n`);
    expect([flow.duplicateIds(), x(flow, 'a')]).toEqual([[], 60]);
    expect(text()).toBe('M135,40L575,0');
  });

  it('leaves nothing behind, in any destruction order', async () => {
    const { fixture, parent, flow, store, text } = await board();
    parent.tasks.update((tasks) => tasks.slice(0, 1));
    await fixture.whenStable();
    // The edge outlives its node: it has no end points, and nothing throws.
    expect([text(), store.indexes.connections('b')]).toEqual(['', ['ab']]);

    flow.lifecycle.length = 0;
    parent.shown.set(false);
    await fixture.whenStable();
    process.stdout.write(`\n[destroy all] ${flow.lifecycle.join(', ')}\n`);
    expect(flow.lifecycle).toHaveLength(2);
    expect([store.nodeIds(), store.edgeIds(), store.statistics().slots]).toEqual([[], [], 0]);
  });
});
