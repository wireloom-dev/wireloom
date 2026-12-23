import { ApplicationRef, Component, computed, signal, viewChild } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ArrayFlow } from '../angular/array-flow';
import { Canvas, RenderLog, STORE } from '../angular/canvas';
import { ArraySignalStore, VersionSignalStore } from '../store/alternatives';
import { graph } from '../store/graph';
import type { EntityStore, Node } from '../store/model';
import { SignalPerEntityStore } from '../store/signal-per-entity';
import type { NodeChangeset } from '../store/transactions';

const node = (id: string, x: number): Node => ({ id, position: { x, y: 0 } });
const initial = (): readonly Node[] => [node('a', 1), node('b', 2)];
const xs = (nodes: readonly Node[] | undefined): number[] => (nodes ?? []).map((n) => n.position.x);
const moveA = (x: number) => (nodes: readonly Node[]) =>
  nodes.map((n) => (n.id === 'a' ? { ...n, position: { x, y: 0 } } : n));

async function host<T>(type: new () => T) {
  const fixture = TestBed.createComponent(type);
  await fixture.whenStable();
  return { fixture, parent: fixture.componentInstance };
}

@Component({
  imports: [ArrayFlow],
  template: `<app-array-flow [(nodes)]="nodes" [deferWriteBack]="defer()" (nodeChanges)="changes.push($event)" />`,
})
class TwoWay {
  readonly flow = viewChild.required(ArrayFlow);
  readonly nodes = signal<readonly Node[]>(initial());
  readonly defer = signal(false);
  readonly changes: NodeChangeset[] = [];
}

@Component({ imports: [ArrayFlow], template: `<app-array-flow [nodes]="nodes()" />` })
class OneWay {
  readonly flow = viewChild.required(ArrayFlow);
  readonly nodes = signal<readonly Node[]>(initial());
}

@Component({ imports: [ArrayFlow], template: `<app-array-flow [defaultNodes]="nodes()" />` })
class Uncontrolled {
  readonly flow = viewChild.required(ArrayFlow);
  readonly nodes = signal<readonly Node[]>(initial());
}

@Component({
  imports: [ArrayFlow],
  template: `<app-array-flow [(nodes)]="nodes" controlled (nodeChanges)="changes.push($event)" />`,
})
class Controlled {
  readonly flow = viewChild.required(ArrayFlow);
  readonly nodes = signal<readonly Node[]>(initial());
  readonly changes: NodeChangeset[] = [];
}

const stateX = (flow: ArrayFlow): number | undefined => flow.getInternalNode('a')?.geometry.x;

describe('state modes, without looking for output listeners', () => {
  it('[(nodes)]: applies and writes back, and the write-back is not reconciled again', async () => {
    const { fixture, parent } = await host(TwoWay);
    const before = parent.flow().reconciliations;
    parent.flow().setNodes(moveA(5));
    expect(xs(parent.nodes())).toEqual([5, 2]);
    await fixture.whenStable();
    expect(parent.flow().reconciliations).toBe(before);
    expect(parent.changes.map((c) => c.changes.map((x) => x.type))).toEqual([['replace']]);
  });

  it('[nodes]: flow-local until the parent pushes a new reference', async () => {
    const { fixture, parent } = await host(OneWay);
    parent.flow().setNodes(moveA(5));
    await fixture.whenStable();
    expect([stateX(parent.flow()), xs(parent.nodes())]).toEqual([5, [1, 2]]);
    parent.nodes.set(initial());
    await fixture.whenStable();
    expect(stateX(parent.flow())).toBe(1);
  });

  it('[defaultNodes]: the initial value only', async () => {
    const { fixture, parent } = await host(Uncontrolled);
    parent.flow().setNodes(moveA(5));
    parent.nodes.set([node('z', 0)]);
    await fixture.whenStable();
    expect(parent.flow().store.nodeIds()).toEqual(['a', 'b']);
    expect(stateX(parent.flow())).toBe(5);
  });

  it('controlled: emits only', async () => {
    const { fixture, parent } = await host(Controlled);
    parent.flow().setNodes(moveA(5));
    await fixture.whenStable();
    expect(parent.changes).toHaveLength(1);
    expect([stateX(parent.flow()), xs(parent.nodes())]).toEqual([1, [1, 2]]);
  });
});

describe('read after write in one task', () => {
  it('setNodes(x); getInternalNode(id)', async () => {
    const { parent } = await host(TwoWay);
    parent.flow().setNodes(moveA(5));
    expect(stateX(parent.flow())).toBe(5);
  });

  it('two-way, with an undelivered parent write: the later flow write wins on both sides', async () => {
    const { fixture, parent } = await host(TwoWay);
    parent.nodes.set([node('a', 100), node('b', 2)]);
    // The limit of any child component: it cannot see a parent signal before the binding is updated.
    expect(stateX(parent.flow())).toBe(1);
    parent.flow().setNodes(moveA(5));
    expect(stateX(parent.flow())).toBe(5);
    await fixture.whenStable();
    expect([stateX(parent.flow()), xs(parent.nodes())]).toEqual([5, [5, 2]]);
  });

  it('one-way, with an undelivered parent write: the parent array replaces the state when it arrives', async () => {
    const { fixture, parent } = await host(OneWay);
    parent.nodes.set([node('a', 100)]);
    parent.flow().setNodes(moveA(5));
    expect(stateX(parent.flow())).toBe(5);
    await fixture.whenStable();
    expect(stateX(parent.flow())).toBe(100);
  });

  it('reconciles a pending input on demand, before any change detection', async () => {
    const { parent } = await host(TwoWay);
    parent.flow().nodes.set([node('a', 7)]);
    expect(stateX(parent.flow())).toBe(7);
    expect(xs(parent.flow().store.snapshot())).toEqual([7]);
  });

  it('can be read inside a computed, which does not write and follows the reconciliation', async () => {
    const { fixture, parent } = await host(TwoWay);
    const x = TestBed.runInInjectionContext(() => computed(() => stateX(parent.flow())));
    expect(x()).toBe(1);
    parent.flow().nodes.set([node('a', 7)]);
    expect(x()).toBe(1);
    // A first evaluation while the input is pending reads the current state and does not throw.
    expect(computed(() => stateX(parent.flow()))()).toBe(1);
    await fixture.whenStable();
    expect(x()).toBe(7);
  });
});

describe('write-back deferred to the end of a live transaction', () => {
  it('keeps the dragged position when the application pushes a new array mid-drag', async () => {
    const { fixture, parent } = await host(TwoWay);
    parent.defer.set(true);
    await fixture.whenStable();
    const live = parent.flow().transactions.live('user');
    live.update([{ type: 'position', id: 'a', position: { x: 40, y: 0 }, dragging: true }]);
    expect(xs(parent.nodes())).toEqual([1, 2]);

    parent.nodes.update((nodes) => [...nodes, node('c', 3)]);
    await fixture.whenStable();
    expect(stateX(parent.flow())).toBe(40);

    parent.flow().commitLive(live);
    expect(xs(parent.nodes())).toEqual([40, 2, 3]);
  });
});

describe('one dragged node among 10k, in real zoneless components', () => {
  const designs: [string, () => EntityStore][] = [
    ['(a) signal per entity', () => new SignalPerEntityStore()],
    ['(b) array signal', () => new ArraySignalStore()],
    ['(c) version signal', () => new VersionSignalStore()],
  ];

  it.each(designs)(
    '%s re-executes one node view and only its edge views',
    async (name, create) => {
      const store = create();
      const { nodes, edges } = graph(10_000);
      store.setNodes(nodes);
      store.setEdges(edges);
      TestBed.configureTestingModule({ providers: [{ provide: STORE, useValue: store }] });
      const fixture = TestBed.createComponent(Canvas);
      await fixture.whenStable();
      const log = TestBed.inject(RenderLog);
      log.take();
      store.counters.geometry = 0;
      store.counters.endpoints = 0;

      store.move([['n5000', { x: 1, y: 2 }]]);
      await fixture.whenStable();

      expect(log.take()).toEqual(['edge:e5000', 'edge:e5001', 'node:n5000']);
      expect(store.counters).toEqual({ geometry: 1, endpoints: 2 });
      const element = (fixture.nativeElement as HTMLElement).querySelector('[data-node="n5000"]');
      expect(element?.textContent).toBe('1,2');

      const application = TestBed.inject(ApplicationRef);
      const times: number[] = [];
      for (let frame = 0; frame < 30; frame++) {
        const from = performance.now();
        store.move([['n5000', { x: frame, y: 3 }]]);
        application.tick();
        times.push(performance.now() - from);
      }
      times.sort((a, b) => a - b);
      process.stdout.write(`\n[10k components, jsdom, dev build] ${name}: ${String(times[15]?.toFixed(2))} ms/frame\n`);
    },
    120_000,
  );
});
