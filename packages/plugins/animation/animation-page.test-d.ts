import { Component, Directive, ViewEncapsulation, signal, type Provider, type Type } from '@angular/core';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { Wireloom, provideFlow, type CommittedTransaction, type Edge, type Node } from '@wireloom/core';
import { FlowHarness, provideWireloomTesting } from '@wireloom/primitives/testing';
import { ManualClock } from '@wireloom/primitives';
import { AnimatedEdge, injectNodeAnimation } from './public-api';

/*
 * The pages of the specs of this directory. With this name the file is type checked, linted and not shipped.
 */

@Directive()
export abstract class Page {
  readonly nodes = signal<Node[]>([
    { id: 'a', position: { x: 0, y: 0 }, data: { label: 'A' } },
    { id: 'b', position: { x: 0, y: 200 }, data: { label: 'B' } },
    { id: 'c', position: { x: 300, y: 200 }, data: { label: 'C' } },
  ]);
  readonly edges = signal<Edge[]>([]);
  readonly controlled = signal(false);
  readonly edgeTypes = { animated: AnimatedEdge };
}

@Component({
  imports: [Wireloom],
  providers: [provideFlow()],
  template: `<wire-loom [(nodes)]="nodes" [(edges)]="edges" [controlled]="controlled()" [edgeTypes]="edgeTypes" />`,
  encapsulation: ViewEncapsulation.None,
})
export class Animating extends Page {
  readonly animation = injectNodeAnimation();
}

export interface Opened<T extends Page> {
  readonly fixture: ComponentFixture<T>;
  readonly page: T;
  readonly flow: FlowHarness;
  readonly clock: ManualClock;
  /** The committed transactions. */
  readonly committed: CommittedTransaction[];
  readonly position: (id: string) => { x: number; y: number };
}

/** Opens a page, with a clock that the test moves. */
export async function open<T extends Page>(
  type: Type<T>,
  setUp: (page: T) => void = () => undefined,
  providers: Provider[] = [],
): Promise<Opened<T>> {
  const clock = new ManualClock();
  TestBed.configureTestingModule({ providers: [provideWireloomTesting({ clock }), ...providers] });
  const fixture = TestBed.createComponent(type);
  setUp(fixture.componentInstance);
  const flow = FlowHarness.find(fixture);
  await flow.settle();
  await fixture.whenStable();
  const committed: CommittedTransaction[] = [];
  flow.runtime.events.on('transaction', (transaction) => committed.push(transaction));
  const position = (id: string): { x: number; y: number } => {
    const node = flow.runtime.nodes.node(id);
    if (!node) throw new Error(`No node ${id}.`);
    return node.position;
  };
  return { fixture, page: fixture.componentInstance, flow, clock, committed, position };
}

/** Stands for `matchMedia` of the window, with a setting the test changes. */
export function stubReducedMotion(initially = false): { set(reduced: boolean): void; listeners: () => number } {
  const listeners = new Set<(event: { matches: boolean }) => void>();
  let matches = initially;
  vi.stubGlobal('matchMedia', () => ({
    get matches() {
      return matches;
    },
    addEventListener: (_: string, listener: (event: { matches: boolean }) => void) => listeners.add(listener),
    removeEventListener: (_: string, listener: (event: { matches: boolean }) => void) => listeners.delete(listener),
  }));
  return {
    set: (reduced) => {
      matches = reduced;
      for (const listener of listeners) listener({ matches });
    },
    listeners: () => listeners.size,
  };
}
