import { Component, Directive, ViewEncapsulation, signal, type Provider, type Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FlowProvider, Wireloom, type CommittedTransaction, type Edge, type Node } from '@wireloom/core';
import { FlowHarness, provideWireloomTesting } from '@wireloom/primitives/testing';
import { WlClipboard, injectClipboard, type ClipboardFilter } from './public-api';

/*
 * The pages of the specs of this directory. With this name the file is type checked, linted and not shipped.
 */

/** `a` joined to `b`, and `one` joined to `two` inside `group`, which is joined to `b`. */
@Directive()
export abstract class Page {
  readonly nodes = signal<Node[]>([
    { id: 'a', position: { x: 0, y: 0 }, data: { label: 'A' } },
    { id: 'b', position: { x: 300, y: 0 }, data: {} },
    { id: 'group', position: { x: 0, y: 200 }, width: 400, height: 200, data: {} },
    { id: 'one', parentId: 'group', extent: 'parent', position: { x: 20, y: 60 }, data: {} },
    { id: 'two', parentId: 'group', position: { x: 200, y: 60 }, data: {} },
  ]);
  readonly edges = signal<Edge[]>([
    { id: 'ab', source: 'a', target: 'b' },
    { id: 'inside', source: 'one', target: 'two', label: 'kept' },
    { id: 'out', source: 'two', target: 'b' },
  ]);
  readonly filter = signal<ClipboardFilter | undefined>(undefined);
  readonly placement = signal<'pointer' | 'offset'>('pointer');
  readonly system = signal(true);
  readonly snap = signal(false);
}

@Component({
  selector: 'app-tools',
  template: `
    <button type="button" class="copy" [disabled]="!clipboard.canCopy()" (click)="clipboard.copy()">Copy</button>
    <button type="button" class="paste" [disabled]="!clipboard.canPaste()" (click)="clipboard.paste()">Paste</button>
    <input aria-label="Text" />
  `,
  encapsulation: ViewEncapsulation.None,
})
export class Tools {
  readonly clipboard = injectClipboard();
}

@Component({
  imports: [Tools, WlClipboard, Wireloom],
  template: `<wire-loom
    wlClipboard
    [clipboardFilter]="filter()"
    [clipboardPlacement]="placement()"
    [systemClipboard]="system()"
    [snapToGrid]="snap()"
    [snapGrid]="[15, 15]"
    [(nodes)]="nodes"
    [(edges)]="edges"
    ><app-tools
  /></wire-loom>`,
  encapsulation: ViewEncapsulation.None,
})
export class OnFlow extends Page {}

@Component({
  imports: [FlowProvider, Tools, WlClipboard, Wireloom],
  template: `<wl-flow-provider wlClipboard
    ><app-tools /><wire-loom [(nodes)]="nodes" [(edges)]="edges"
  /></wl-flow-provider>`,
  encapsulation: ViewEncapsulation.None,
})
export class OnProvider extends Page {}

/** A clipboard of the browser. `refuse` makes it do what a browser without the permission does. */
export function fakeClipboard(start = '') {
  const system = {
    text: start,
    refuse: false,
    reads: 0,
    writeText: (text: string): Promise<void> => {
      if (system.refuse) return Promise.reject(new DOMException('Denied.', 'NotAllowedError'));
      system.text = text;
      return Promise.resolve();
    },
    readText: (): Promise<string> => {
      system.reads += 1;
      return system.refuse
        ? Promise.reject(new DOMException('Denied.', 'NotAllowedError'))
        : Promise.resolve(system.text);
    },
  };
  give(system);
  return system;
}

/** Puts something in the place of the clipboard of the browser. jsdom has none. */
export function give(clipboard: unknown): void {
  Object.defineProperty(navigator, 'clipboard', { value: clipboard, configurable: true });
}

export function takeAway(): void {
  Reflect.deleteProperty(navigator, 'clipboard');
}

/** Opens a page. */
export async function open<T extends Page>(page: Type<T>, providers: Provider[] = []) {
  TestBed.configureTestingModule({ providers: [provideWireloomTesting(), ...providers] });
  return start(page);
}

/** Opens a page beside the ones that are open. */
export async function start<T extends Page>(page: Type<T>) {
  const fixture = TestBed.createComponent(page);
  const flow = FlowHarness.find(fixture);
  await flow.settle();
  const steps: CommittedTransaction[] = [];
  flow.runtime.events.on('transaction', (step) => {
    // The browser measures the new nodes, which nobody has asked for.
    if (step.meta.label !== 'measure') steps.push(step);
  });
  const component = fixture.componentInstance;
  const { commands, selection } = flow.runtime;
  return {
    page: component,
    root: fixture.nativeElement as HTMLElement,
    fixture,
    flow,
    steps,
    /** Selects nodes, and forgets the step that makes. */
    select: async (...nodes: string[]) => {
      selection.replace({ nodes });
      await flow.settle();
      steps.length = 0;
    },
    run: async (id: 'copy' | 'cut' | 'paste' | 'duplicate') => {
      const result = await commands.execute(`clipboard.${id}`);
      await flow.settle();
      return result;
    },
    node: (id: string | undefined) => component.nodes().find((node) => node.id === id),
    edge: (id: string | undefined) => component.edges().find((edge) => edge.id === id),
  };
}
