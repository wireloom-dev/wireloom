import { Component, Directive, signal, type Provider, type Type, ViewEncapsulation } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Wireloom, type CommittedTransaction, type Edge, type Node } from '@wireloom/core';
import { FlowHarness, provideWireloomTesting } from '@wireloom/primitives/testing';
import { WlGrouping } from './public-api';

/*
 * The pages of the specs of this directory. With this name the file is type checked, linted and not shipped.
 */

/**
 * `in` leads into the group `g` with `a`, `b` and the inner group `h` with `c`, and `c` leads to `out`. `b` stays in its
 * parent.
 */
export const diagram = (): { nodes: Node[]; edges: Edge[] } => ({
  nodes: [
    { id: 'in', position: { x: 0, y: 0 }, data: { label: 'In' } },
    { id: 'g', type: 'group', position: { x: 200, y: 100 }, width: 500, height: 300, data: { label: 'G' } },
    { id: 'a', parentId: 'g', position: { x: 10.1, y: 20.2 }, data: { label: 'A' } },
    { id: 'b', parentId: 'g', position: { x: 10, y: 120 }, extent: 'parent', data: { label: 'B' } },
    { id: 'h', type: 'group', parentId: 'g', position: { x: 250, y: 50 }, width: 200, height: 200, data: {} },
    { id: 'c', parentId: 'h', position: { x: 20, y: 30 }, data: { label: 'C' } },
    { id: 'out', position: { x: 800, y: 0 }, data: { label: 'Out' } },
  ],
  edges: [
    { id: 'in-a', source: 'in', target: 'a' },
    { id: 'a-b', source: 'a', target: 'b' },
    { id: 'b-c', source: 'b', target: 'c', data: { weight: 1 } },
    { id: 'c-out', source: 'c', sourceHandle: null, target: 'out' },
  ],
});

/** The state of a page, which starts with {@link diagram}. */
@Directive()
export abstract class Page {
  readonly nodes = signal(diagram().nodes);
  readonly edges = signal(diagram().edges);
}

@Component({
  imports: [WlGrouping, Wireloom],
  template: `<wire-loom
    wlGrouping
    #grouping="wlGrouping"
    [groupType]="types()"
    [groupPadding]="padding()"
    [groupOnDrop]="onDrop()"
    [collapsedSize]="size()"
    [collapsedType]="type()"
    [nodeOrigin]="origin()"
    [nodeExtent]="extent()"
    [(nodes)]="nodes"
    [(edges)]="edges"
  />`,
  encapsulation: ViewEncapsulation.None,
})
export class Editor extends Page {
  readonly types = signal<string | string[]>('group');
  readonly padding = signal(20);
  readonly onDrop = signal(true);
  readonly size = signal<{ width: number; height: number } | null>({ width: 150, height: 40 });
  readonly type = signal<string | null>('default');
  readonly origin = signal<[number, number]>([0, 0]);
  readonly extent = signal<[[number, number], [number, number]]>([
    [-Infinity, -Infinity],
    [Infinity, Infinity],
  ]);
}

/** Opens a page, after `prepare` has changed its state. */
export async function open<T extends Page>(page: Type<T>, prepare?: (page: T) => void, providers: Provider[] = []) {
  TestBed.configureTestingModule({ providers: [provideWireloomTesting(), ...providers] });
  const fixture = TestBed.createComponent(page);
  prepare?.(fixture.componentInstance);
  const flow = FlowHarness.find(fixture);
  await flow.settle();
  const steps: CommittedTransaction[] = [];
  flow.runtime.events.on('transaction', (step) => {
    // What the browser measures and what is selected are transactions too, but not of interest here.
    const isStep = step.edgeChanges.length > 0 || step.nodeChanges.some(({ type }) => type !== 'select');
    if (isStep && step.meta.label !== 'measure' && step.meta.origin !== 'history') steps.push(step);
  });
  const { commands, nodes, transactions } = flow.runtime;
  const run = async <Result>(id: string, input?: unknown): Promise<Result> => {
    const result = await commands.execute(id, input);
    await flow.settle();
    return result as Result;
  };
  const undone: CommittedTransaction[] = [];
  /** Takes back the last step, or brings one back, as the extension for undo does. Plugins do not import each other. */
  const replay = async (from: CommittedTransaction[], to: CommittedTransaction[], pick: 'inverse' | 'self') => {
    const step = from.pop();
    if (!step) throw new Error('There is no step.');
    to.push(step);
    transactions.commit(pick === 'inverse' ? step.inverse : step, { origin: 'history', label: pick });
    await flow.settle();
  };
  const nodeOf = (id: string) => fixture.componentInstance.nodes().find((node) => node.id === id);
  const edgeOf = (id: string) => fixture.componentInstance.edges().find((edge) => edge.id === id);
  return {
    page: fixture.componentInstance,
    root: fixture.nativeElement as HTMLElement,
    fixture,
    flow,
    steps,
    run,
    undo: () => replay(steps, undone, 'inverse'),
    redo: () => replay(undone, steps, 'self'),
    node: nodeOf,
    edge: edgeOf,
    /** Where a node is on the screen. */
    place: (id: string) => nodes.geometry(id)?.positionAbsolute,
    /** The nodes that are shown. */
    shown: () => nodes.list().flatMap(({ id, hidden }) => (hidden ? [] : [id])),
    /** The edges that are shown, from where to where. */
    lines: () =>
      fixture.componentInstance
        .edges()
        .flatMap(({ source, target, hidden }) => (hidden ? [] : [`${source}-${target}`])),
    /** What the application has, without what is only a matter of the selection. */
    state: () => ({
      nodes: fixture.componentInstance.nodes().map((node) => omit(node, 'selected', 'dragging')),
      edges: fixture.componentInstance.edges().map((edge) => omit(edge, 'selected')),
    }),
  };
}

const omit = <T extends object>(value: T, ...names: readonly (keyof T & string)[]): T =>
  Object.fromEntries(Object.entries(value).filter(([name]) => !names.some((each) => each === name))) as T;
