import { Component, ViewEncapsulation, signal, type Provider, type Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FlowProvider, SelectionMode, Wireloom, type CommittedTransaction, type Edge, type Node } from '@wireloom/core';
import { FlowHarness, provideWireloomTesting } from '@wireloom/primitives/testing';
import { WlFreehand, WlLasso, freehandNodeTypes, type LassoMode } from './public-api';

export interface Point {
  readonly x: number;
  readonly y: number;
}

/** Three nodes of 150 by 40 in a row, `a` joined to `b`, with `o` between them. */
@Component({ template: '', encapsulation: ViewEncapsulation.None })
export class Page {
  readonly nodes = signal<Node[]>([
    { id: 'a', position: { x: 0, y: 0 }, data: {} },
    { id: 'o', position: { x: 300, y: 0 }, data: {} },
    { id: 'b', position: { x: 600, y: 0 }, data: {} },
  ]);
  readonly edges = signal<Edge[]>([{ id: 'ab', source: 'a', target: 'b' }]);
  readonly lasso = signal(true);
  readonly pen = signal(true);
  readonly mode = signal<LassoMode>('replace');
  readonly selectionMode = signal<SelectionMode>(SelectionMode.Full);
  readonly selectionOnDrag = signal(false);
  readonly panOnDrag = signal<boolean | number[]>(true);
  readonly zoomOnPinch = signal(true);
  readonly shown = signal(true);
  readonly heard: string[] = [];
  readonly types = freehandNodeTypes;
}

export const bound = `[(nodes)]="nodes" [(edges)]="edges" [nodeTypes]="types" [selectionMode]="selectionMode()"
  [selectionOnDrag]="selectionOnDrag()" [panOnDrag]="panOnDrag()" [zoomOnPinch]="zoomOnPinch()"
  (selectionStart)="heard.push('start')" (selectionEnd)="heard.push('end')"`;

@Component({
  imports: [WlLasso, Wireloom],
  template: `@if (shown()) {
    <wire-loom [wlLasso]="lasso()" [lassoMode]="mode()" ${bound} />
  }`,
  encapsulation: ViewEncapsulation.None,
})
export class Lassoed extends Page {}

@Component({
  imports: [FlowProvider, WlLasso, Wireloom],
  template: `<wl-flow-provider wlLasso><wire-loom ${bound} /></wl-flow-provider>`,
  encapsulation: ViewEncapsulation.None,
})
export class LassoedInProvider extends Page {}

@Component({
  imports: [WlFreehand, WlLasso, Wireloom],
  template: `@if (shown()) {
    <wire-loom [wlFreehand]="pen()" [wlLasso]="false" freehandColor="#d33" freehandWidth="4" ${bound} />
  }`,
  encapsulation: ViewEncapsulation.None,
})
export class Drawing extends Page {}

export async function open<T extends Page>(page: Type<T>, prepare?: (page: T) => void, providers: Provider[] = []) {
  TestBed.configureTestingModule({ providers: [provideWireloomTesting(), ...providers] });
  const fixture = TestBed.createComponent(page);
  prepare?.(fixture.componentInstance);
  const flow = FlowHarness.find(fixture);
  await flow.settle();
  const steps: CommittedTransaction[] = [];
  flow.runtime.events.on('transaction', (step) => {
    const measured = step.nodeChanges.every((change) => change.type === 'dimensions' && !change.setAttributes);
    if (step.edgeChanges.length > 0 || !measured) steps.push(step);
  });
  const root = fixture.nativeElement as HTMLElement;
  const { driver, runtime } = flow;
  /** Presses at the first point and moves along the others, without letting go. */
  const draw = (points: readonly Point[], pointer: { pointerId?: number; pointerType?: 'mouse' | 'touch' } = {}) => {
    const [first, ...rest] = points;
    if (!first) return;
    driver.down(first, pointer);
    for (const point of rest) driver.move(point, pointer);
  };
  return {
    page: fixture.componentInstance,
    flow,
    driver,
    root,
    steps,
    draw,
    /** Draws along the points and lets go. */
    async drawn(points: readonly Point[]): Promise<void> {
      draw(points);
      driver.up();
      await flow.settle();
    },
    selected: () => [...runtime.selection.nodeIds()],
    line: () => root.querySelector('.wl-lasso-line, .wl-freehand-preview'),
    strokes: () => fixture.componentInstance.nodes().filter(({ type }) => type === 'freehand'),
  };
}

/** A closed line around the rectangle from one corner to the other. */
export const around = (left: number, top: number, right: number, bottom: number): Point[] => [
  { x: left, y: top },
  { x: right, y: top },
  { x: right, y: bottom },
  { x: left, y: bottom },
  { x: left, y: top },
];
