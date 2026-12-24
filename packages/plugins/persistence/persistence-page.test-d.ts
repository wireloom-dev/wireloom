import { Component, Directive, ViewEncapsulation, signal, type Provider, type Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FlowProvider, Wireloom, type Edge, type Node, type Viewport } from '@wireloom/core';
import { FlowHarness, provideWireloomTesting } from '@wireloom/primitives/testing';
import {
  WlPersistence,
  injectPersistence,
  toSnapshot,
  type FlowSnapshot,
  type SnapshotMigrations,
  type StorageAdapter,
} from './public-api';

/*
 * The pages of the specs of this directory. With this name the file is type checked, linted and not shipped.
 */

/** A storage in memory. With `slow` its answers wait until the test lets them go. */
export class MemoryAdapter implements StorageAdapter {
  readonly stored = new Map<string, unknown>();
  /** What was asked, in order. */
  readonly calls: string[] = [];
  /** Thrown by the next calls. */
  failure: Error | undefined;
  slow = false;
  private readonly held: (() => void)[] = [];

  load(key: string): unknown {
    return this.answer(`load ${key}`, () => this.stored.get(key));
  }
  save(key: string, snapshot: FlowSnapshot): void | Promise<void> {
    return this.answer(`save ${key}`, () => void this.stored.set(key, structuredClone(snapshot)));
  }
  remove(key: string): void | Promise<void> {
    return this.answer(`remove ${key}`, () => void this.stored.delete(key));
  }

  /** Lets the oldest answer go. */
  async release(): Promise<void> {
    this.held.shift()?.();
    await settled();
  }

  private answer<Result>(call: string, work: () => Result): Result | Promise<Result> {
    this.calls.push(call);
    if (this.failure) throw this.failure;
    if (!this.slow) return work();
    return new Promise((resolve) => {
      this.held.push(() => {
        resolve(work());
      });
    });
  }
}

/** Lets promises run. */
export const settled = (): Promise<void> => new Promise((resolve) => setTimeout(resolve));

@Directive()
export abstract class Page {
  readonly nodes = signal<Node[]>([
    { id: 'a', position: { x: 0, y: 0 }, data: { label: 'A' }, style: { backgroundColor: 'red' } },
    { id: 'group', position: { x: 0, y: 200 }, width: 300, height: 200, data: {} },
    {
      id: 'child',
      parentId: 'group',
      extent: 'parent',
      position: { x: 20, y: 60 },
      data: { list: [1, { deep: null }] },
    },
  ]);
  readonly edges = signal<Edge[]>([
    { id: 'ab', source: 'a', target: 'child', markerEnd: { type: 'arrow' }, data: { weight: 3 } },
  ]);
  readonly viewport = signal<Viewport>({ x: 0, y: 0, zoom: 1 });
  readonly key = signal('one');
  readonly adapter = signal<StorageAdapter>(new MemoryAdapter());
  readonly version = signal(1);
  readonly migrations = signal<SnapshotMigrations>({});
  readonly auto = signal(true);
}

@Component({ selector: 'app-inside', template: '', encapsulation: ViewEncapsulation.None })
export class Inside {
  readonly persistence = injectPersistence();
}

@Component({
  imports: [Inside, WlPersistence, Wireloom],
  template: `<wire-loom
    [wlPersistence]="key()"
    [storageAdapter]="adapter()"
    [snapshotVersion]="version()"
    [snapshotMigrations]="migrations()"
    [autosave]="auto()"
    [(nodes)]="nodes"
    [(edges)]="edges"
    [(viewport)]="viewport"
    ><app-inside
  /></wire-loom>`,
  encapsulation: ViewEncapsulation.None,
})
export class OnFlow extends Page {}

@Component({
  imports: [FlowProvider, Inside, WlPersistence, Wireloom],
  template: `<wl-flow-provider wlPersistence="one" [storageAdapter]="adapter()"
    ><app-inside /><wire-loom [(nodes)]="nodes" [(edges)]="edges"
  /></wl-flow-provider>`,
  encapsulation: ViewEncapsulation.None,
})
export class OnProvider extends Page {}

@Component({
  imports: [Inside, WlPersistence, Wireloom],
  template: `<wire-loom
    wlPersistence="one"
    controlled
    [storageAdapter]="adapter()"
    [nodes]="nodes()"
    [edges]="edges()"
    (nodeChanges)="heard.push($event)"
    ><app-inside
  /></wire-loom>`,
  encapsulation: ViewEncapsulation.None,
})
export class Controlled extends Page {
  readonly heard: unknown[] = [];
}

/** Opens a page. `prepare` runs before its first render. */
export async function open<T extends Page>(
  page: Type<T>,
  prepare: (page: T, adapter: MemoryAdapter) => void = () => undefined,
  providers: Provider[] = [],
) {
  TestBed.configureTestingModule({ providers: [provideWireloomTesting(), ...providers] });
  const fixture = TestBed.createComponent(page);
  const adapter = new MemoryAdapter();
  fixture.componentInstance.adapter.set(adapter);
  prepare(fixture.componentInstance, adapter);
  const flow = FlowHarness.find(fixture);
  await flow.settle();
  const inside = fixture.debugElement.query(({ componentInstance }) => componentInstance instanceof Inside);
  return {
    page: fixture.componentInstance,
    persistence: (inside.componentInstance as Inside).persistence,
    adapter,
    flow,
    fixture,
  };
}

/** What is in the diagram, without what a gesture leaves in it. */
export const diagramOf = ({ nodes, edges }: Pick<Page, 'nodes' | 'edges'>) => {
  const { nodes: allNodes, edges: allEdges } = toSnapshot({
    nodes: nodes(),
    edges: edges(),
    viewport: { x: 0, y: 0, zoom: 1 },
  });
  return { nodes: allNodes, edges: allEdges };
};
