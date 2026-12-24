// What an extension package can do with public API only. The plugins are in the two files next to this one.
import { Component, inject, signal, viewChild } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { Edge, Node, NodeChangeset } from '@wireloom/kernel';
import { WlFlow } from '@wireloom/primitives';
import { FlowHarness, provideWireloomTesting } from '@wireloom/primitives/testing';
import { Autosave, provideBoard, type BoardLog } from './board-plugin.test-d';
import { Arrays, Canvas, row } from './flow-page.test-d';
import { UndoRedo } from './undo-redo.test-d';

@Component({
  imports: [Arrays, Canvas, UndoRedo, WlFlow],
  template: `
    <div
      wlFlow
      appUndoRedo
      appArrays
      [controlled]="controlled()"
      [(nodes)]="nodes"
      [(edges)]="edges"
      (nodeChanges)="changes.push($event)"
    >
      <app-canvas />
    </div>
  `,
})
class Editor {
  readonly controlled = signal(false);
  readonly nodes = signal<Node[] | undefined>(row().nodes);
  readonly edges = signal<Edge[] | undefined>(row().edges);
  readonly history = viewChild.required(UndoRedo);
  protected readonly changes: NodeChangeset[] = [];
  /** The document without what a step does not cover. */
  readonly graph = () => ({
    nodes: this.nodes()?.map(({ id, position, data }) => ({ id, position, data })),
    edges: this.edges()?.map(({ id, source, target }) => ({ id, source, target })),
  });
}

describe('undo and redo with public API', () => {
  it('takes back a drag, a connection and a delete, one step each, and does them again', async () => {
    TestBed.configureTestingModule({ providers: [provideWireloomTesting()] });
    const fixture = TestBed.createComponent(Editor);
    const flow = FlowHarness.find(fixture);
    await flow.settle();
    const { history, graph } = fixture.componentInstance;
    const { commands } = flow.runtime;
    expect(history().done()).toEqual([]);
    expect(commands.canExecute('history.undo')()).toBe(false);

    const states = [graph()];
    await flow.node('a').drag({ x: 30, y: 40 });
    states.push(graph());
    await flow.connect({ source: 'b', target: 'c' });
    states.push(graph());
    await flow.node('b').click();
    await flow.press('Backspace');
    states.push(graph());
    expect(states.map(({ nodes, edges }) => [nodes?.length, edges?.length])).toEqual([
      [3, 1],
      [3, 1],
      [3, 2],
      [2, 0],
    ]);
    expect(states[1]?.nodes?.[0]?.position).toEqual({ x: 30, y: 40 });
    expect(history().done()).toHaveLength(3);

    for (const state of [states[2], states[1], states[0]]) {
      await flow.press('Control+z');
      expect(graph()).toEqual(state);
    }
    expect(commands.canExecute('history.undo')()).toBe(false);
    for (const state of states.slice(1)) {
      await flow.press('Control+y');
      expect(graph()).toEqual(state);
    }
    expect(commands.canExecute('history.redo')()).toBe(false);

    await flow.press('Control+z');
    await flow.node('c').drag({ x: 5, y: 5 });
    expect(history().undone()).toEqual([]);
  });

  it('leaves alone what the application has written meanwhile, also right before the step', async () => {
    TestBed.configureTestingModule({ providers: [provideWireloomTesting()] });
    const fixture = TestBed.createComponent(Editor);
    const flow = FlowHarness.find(fixture);
    await flow.settle();
    const { nodes, history } = fixture.componentInstance;
    const { commands } = flow.runtime;
    const write = (label: string): void => {
      nodes.update((all) => all?.map((node) => (node.id === 'b' ? { ...node, data: { label } } : node)));
    };
    await flow.node('a').drag({ x: 30, y: 40 });
    const found = (id: string) => nodes()?.find((node) => node.id === id);

    write('before undo');
    void commands.execute('history.undo');
    expect([found('a')?.position, found('b')?.data]).toEqual([{ x: 0, y: 0 }, { label: 'before undo' }]);
    write('before redo');
    void commands.execute('history.redo');
    expect([found('a')?.position, found('b')?.data]).toEqual([{ x: 30, y: 40 }, { label: 'before redo' }]);
    await flow.settle();
    expect(found('b')?.data).toEqual({ label: 'before redo' });
    // A write of the application is no step.
    expect(history().done()).toHaveLength(1);
  });
});

describe('a plugin of the flow', () => {
  it('adds a command, a key, an interceptor and a handler with provideWireloom()', async () => {
    const log: BoardLog = { dragged: [], ended: [] };
    TestBed.configureTestingModule({ providers: [provideWireloomTesting(), provideBoard(log)] });
    const fixture = TestBed.createComponent(Editor);
    const flow = FlowHarness.find(fixture);
    await flow.node('a').drag({ x: -50, y: 20 });
    expect(flow.node('a').position()).toEqual({ x: 0, y: 20 });
    expect(log.dragged).toEqual(['a']);

    const { commands, selection } = flow.runtime;
    selection.replace({ nodes: ['b'] });
    expect(commands.canExecute('board.alignLeft')()).toBe(false);
    selection.replace({ nodes: ['b', 'c'] });
    const steps = fixture.componentInstance.history().done().length;
    await flow.press('Control+l');
    expect(flow.nodes().map((node) => node.position().x)).toEqual([0, 200, 200]);
    expect(fixture.componentInstance.history().done()).toHaveLength(steps + 1);

    fixture.destroy();
    expect(log.ended).toEqual(['board']);
  });

  it('is a behaviour of a component through hostDirectives', async () => {
    @Component({
      selector: 'app-board',
      hostDirectives: [WlFlow, { directive: Arrays, inputs: ['nodes'] }, Autosave],
      imports: [Canvas],
      template: '<app-canvas />',
    })
    class Board {
      readonly autosave = inject(Autosave);
    }
    @Component({ imports: [Board], template: '<app-board [nodes]="nodes" />' })
    class Page {
      readonly nodes = row().nodes;
      readonly board = viewChild.required(Board);
    }
    TestBed.configureTestingModule({ providers: [provideWireloomTesting()] });
    const fixture = TestBed.createComponent(Page);
    const flow = FlowHarness.find(fixture);
    const { saved } = fixture.componentInstance.board().autosave;
    expect(saved()).toBeUndefined();
    await flow.node('b').drag({ x: 10, y: 10 });
    expect(saved()?.nodes.map(({ id, position }) => [id, position.x])).toEqual([
      ['a', 0],
      ['b', 210],
      ['c', 400],
    ]);
  });
});
