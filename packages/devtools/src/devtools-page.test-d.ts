import { Component, ViewEncapsulation, signal, type Provider, type Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Panel, Wireloom, type Edge, type Node } from '@wireloom/core';
import { FlowHarness, provideWireloomTesting } from '@wireloom/primitives/testing';
import { REFRESH } from './panel/flow-recorder';
import { Devtools } from './public-api';

/*
 * The pages of the specs of this directory. With this name the file is type checked, linted and not shipped.
 */

/** `a` joined to `b`, and `child` inside `group`, joined to `b` as well. */
export class Graph {
  readonly nodes = signal<Node[]>([
    { id: 'a', position: { x: 0, y: 0 }, data: { label: 'First' } },
    { id: 'b', position: { x: 300, y: 0 }, data: { label: 'Second' } },
    { id: 'group', type: 'group', position: { x: 0, y: 200 }, width: 300, height: 200, data: {} },
    { id: 'child', parentId: 'group', position: { x: 20, y: 60 }, data: {} },
  ]);
  readonly edges = signal<Edge[]>([
    { id: 'ab', source: 'a', target: 'b' },
    { id: 'cb', source: 'child', target: 'b' },
  ]);
  readonly open = signal(true);
}

@Component({
  selector: 'app-root',
  imports: [Devtools, Panel, Wireloom],
  template: `<div style="width: 1000px; height: 800px">
    <wire-loom id="flow" [(nodes)]="nodes" [(edges)]="edges">
      <wl-panel position="top-right"><wl-devtools [(open)]="open" /></wl-panel>
    </wire-loom>
  </div>`,
  encapsulation: ViewEncapsulation.None,
})
export class OnePage extends Graph {}

/** Opens a page, with the panel open, and reads and works the panel as a user does. */
export async function openPage<T extends Graph>(page: Type<T>, providers: Provider[] = []) {
  TestBed.configureTestingModule({ providers: [provideWireloomTesting(), ...providers] });
  const fixture = TestBed.createComponent(page);
  const flow = FlowHarness.find(fixture);
  await flow.settle();
  return {
    page: fixture.componentInstance,
    fixture,
    flow,
    panel: new PanelReader(flow, fixture.nativeElement as HTMLElement),
  };
}

/** The panel as a user sees it: by roles, names and texts. */
export class PanelReader {
  constructor(
    private readonly flow: FlowHarness,
    readonly root: HTMLElement,
  ) {}

  /** Waits until the panel has followed. */
  async refresh(): Promise<void> {
    await this.flow.advance(REFRESH + 16);
  }

  all(selector: string): HTMLElement[] {
    return [...this.root.querySelectorAll<HTMLElement>(`wl-devtools ${selector}`)];
  }

  one(selector: string): HTMLElement {
    const [found] = this.all(selector);
    if (!found) throw new Error(`The panel has no ${selector}.`);
    return found;
  }

  /** The text of the shown tab, with single spaces. */
  text(): string {
    return this.one('[role=tabpanel]').textContent.replace(/\s+/g, ' ').trim();
  }

  rows(): string[] {
    return this.all('[role=tabpanel] li').map((row) => row.textContent.replace(/\s+/g, ' ').trim());
  }

  /** The cells of a table by the header of the row. */
  cell(header: string): string {
    const row = this.all('[role=tabpanel] tr').find(
      (each) => each.querySelector('th')?.textContent.replace(/\s+/g, ' ').trim() === header,
    );
    if (!row) throw new Error(`There is no row ${header}.`);
    return [...row.querySelectorAll('td')].map((cell) => cell.textContent.trim()).join(' | ');
  }

  async click(name: string): Promise<void> {
    const button = this.all('button').find((each) => each.textContent.replace(/\s+/g, ' ').trim().startsWith(name));
    if (!button) throw new Error(`There is no button ${name}.`);
    button.click();
    await this.flow.settle();
  }

  async check(): Promise<void> {
    this.one('input[type=checkbox]').click();
    await this.flow.settle();
  }

  async type(text: string): Promise<void> {
    const field = this.one('input[type=search]') as HTMLInputElement;
    field.value = text;
    field.dispatchEvent(new Event('input', { bubbles: true }));
    await this.flow.settle();
  }
}
