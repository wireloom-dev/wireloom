import { Component, ViewEncapsulation, signal, type Provider, type Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Wireloom, type CommittedTransaction, type Edge, type Node } from '@wireloom/core';
import { FlowHarness, provideWireloomTesting } from '@wireloom/primitives/testing';
import { shapeNodeTypes } from './public-api';

@Component({
  imports: [Wireloom],
  template: `<wire-loom
    [(nodes)]="nodes"
    [(edges)]="edges"
    [nodeTypes]="types"
    [nodesDraggable]="draggable()"
    [elementsSelectable]="selectable()"
  />`,
  encapsulation: ViewEncapsulation.None,
})
export class Shapes {
  readonly nodes = signal<Node[]>([
    { id: 'a', type: 'diamond', position: { x: 0, y: 0 }, width: 100, height: 60, data: { label: 'Ready?' } },
    { id: 'b', type: 'note', position: { x: 300, y: 0 }, data: {} },
  ]);
  readonly edges = signal<Edge[]>([]);
  readonly draggable = signal(true);
  readonly selectable = signal(true);
  readonly types = shapeNodeTypes;
}

export async function open<T extends Shapes>(page: Type<T>, prepare?: (page: T) => void, providers: Provider[] = []) {
  TestBed.configureTestingModule({ providers: [provideWireloomTesting(), ...providers] });
  const fixture = TestBed.createComponent(page);
  prepare?.(fixture.componentInstance);
  const flow = FlowHarness.find(fixture);
  await flow.settle();
  const steps: CommittedTransaction[] = [];
  flow.runtime.events.on('transaction', (step) => {
    // Measuring and selecting are not edits.
    const edits = step.nodeChanges.some((change) => change.type !== 'dimensions' && change.type !== 'select');
    if (edits) steps.push(step);
  });
  const root = fixture.nativeElement as HTMLElement;
  const node = (id: string) => root.querySelector<HTMLElement>(`.angular-flow__node[data-id="${id}"]`);
  return {
    page: fixture.componentInstance,
    flow,
    root,
    steps,
    node,
    field: (id: string) => node(id)?.querySelector('textarea') ?? null,
    text: (id: string) => node(id)?.querySelector('.wl-shape-label')?.textContent,
  };
}
