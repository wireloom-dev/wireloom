import { Directive, signal, type Provider, type Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { CommittedTransaction, Edge, Node } from '@wireloom/core';
import { FlowHarness, provideWireloomTesting } from '@wireloom/primitives/testing';

/*
 * The seams an extension of wave 7 needs, tried with the public API before the extension is written: one test or
 * more per work package, named after it. With this name the file is type checked, linted and not shipped.
 */

/** The bindings of a flow with the state of `Page`. */
export const bound = '[(nodes)]="nodes" [(edges)]="edges"';

/** Three nodes in a row, `a` joined to `b`, with `o` between them. */
@Directive()
export abstract class Page {
  readonly nodes = signal<Node[]>([
    { id: 'a', position: { x: 0, y: 0 }, data: {} },
    { id: 'o', position: { x: 300, y: 0 }, data: {} },
    { id: 'b', position: { x: 600, y: 0 }, data: {} },
  ]);
  readonly edges = signal<Edge[]>([{ id: 'ab', source: 'a', target: 'b' }]);
}

/** Opens a page, after `prepare` has changed its state. */
export async function open<T extends Page>(page: Type<T>, providers: Provider[] = [], prepare?: (page: T) => void) {
  TestBed.configureTestingModule({ providers: [provideWireloomTesting(), ...providers] });
  const fixture = TestBed.createComponent(page);
  prepare?.(fixture.componentInstance);
  const flow = FlowHarness.find(fixture);
  await flow.settle();
  const steps: CommittedTransaction[] = [];
  flow.runtime.events.on('transaction', (step) => {
    // A size the browser has found out is a transaction too. It is no step: a history and a binding leave it out.
    const measured = step.nodeChanges.every((change) => change.type === 'dimensions' && !change.setAttributes);
    if (step.edgeChanges.length > 0 || !measured) steps.push(step);
  });
  const root = fixture.nativeElement as HTMLElement;
  return { page: fixture.componentInstance, flow, fixture, root, steps };
}
