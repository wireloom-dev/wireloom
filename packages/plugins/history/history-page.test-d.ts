import { Component, Directive, input, signal, type Provider, type Type, ViewEncapsulation } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FlowProvider, Wireloom, type CommittedTransaction, type Edge, type Node } from '@wireloom/core';
import { FlowHarness, provideWireloomTesting } from '@wireloom/primitives/testing';
import { WlHistory, injectHistory, type HistoryFilter, type HistoryGroup } from './public-api';

/*
 * The pages of the specs of this directory. With this name the file is type checked, linted and not shipped.
 */

/** `a` joined to `b`, `o` between them, and `child` inside `group`. */
@Directive()
export abstract class Page {
  readonly nodes = signal<Node[]>([
    { id: 'a', position: { x: 0, y: 0 }, data: { label: 'A' } },
    { id: 'o', position: { x: 300, y: 0 }, data: {} },
    { id: 'b', position: { x: 600, y: 0 }, data: {} },
    { id: 'group', position: { x: 0, y: 200 }, width: 300, height: 200, data: {} },
    { id: 'child', parentId: 'group', position: { x: 20, y: 60 }, data: {} },
  ]);
  readonly edges = signal<Edge[]>([
    { id: 'ab', source: 'a', target: 'b' },
    { id: 'ob', source: 'o', target: 'b' },
  ]);
  readonly limit = signal(100);
  readonly filter = signal<HistoryFilter | undefined>(undefined);
}

@Component({
  selector: 'app-tools',
  template: `
    <button type="button" class="undo" [disabled]="!history.canUndo()" (click)="history.undo()">Undo</button>
    <button type="button" class="redo" [disabled]="!history.canRedo()" (click)="history.redo()">Redo</button>
  `,
  encapsulation: ViewEncapsulation.None,
})
export class Tools {
  readonly history = injectHistory();
}

@Component({
  imports: [Tools, WlHistory, Wireloom],
  template: `<wire-loom
    wlHistory
    [historyLimit]="limit()"
    [historyFilter]="filter()"
    [(nodes)]="nodes"
    [(edges)]="edges"
    ><app-tools
  /></wire-loom>`,
  encapsulation: ViewEncapsulation.None,
})
export class OnFlow extends Page {}

@Component({
  imports: [FlowProvider, Tools, WlHistory, Wireloom],
  template: `<wl-flow-provider wlHistory
    ><app-tools /><wire-loom [(nodes)]="nodes" [(edges)]="edges"
  /></wl-flow-provider>`,
  encapsulation: ViewEncapsulation.None,
})
export class OnProvider extends Page {}

@Component({
  selector: 'app-grouped',
  imports: [WlHistory, Wireloom],
  template: `<wire-loom wlHistory [historyGroup]="group()" [(nodes)]="nodes" [(edges)]="edges" />`,
  encapsulation: ViewEncapsulation.None,
})
export class Grouped extends Page {
  readonly group = input<HistoryGroup>((previous, next) => previous.meta.label === next.meta.label);
}

/** What the application has. The two lists are never changed, so keeping them is a snapshot. */
export const stateOf = (page: Page) => ({ nodes: page.nodes(), edges: page.edges() });

/** Opens a page. */
export async function open<T extends Page>(page: Type<T>, providers: Provider[] = []) {
  TestBed.configureTestingModule({ providers: [provideWireloomTesting(), ...providers] });
  const fixture = TestBed.createComponent(page);
  const flow = FlowHarness.find(fixture);
  await flow.settle();
  const steps: CommittedTransaction[] = [];
  flow.runtime.events.on('transaction', (step) => steps.push(step));
  const { commands } = flow.runtime;
  const run = async (id: 'history.undo' | 'history.redo') => {
    const done = await commands.execute(id);
    await flow.settle();
    return done;
  };
  return {
    page: fixture.componentInstance,
    root: fixture.nativeElement as HTMLElement,
    fixture,
    flow,
    steps,
    undo: () => run('history.undo'),
    redo: () => run('history.redo'),
    canUndo: commands.canExecute('history.undo'),
    canRedo: commands.canExecute('history.redo'),
  };
}
