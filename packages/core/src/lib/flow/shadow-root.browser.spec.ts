// A whole flow in a component with a shadow root, as an application makes it to keep its styles apart.
import { Component, ViewEncapsulation, signal, type Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MarkerType, type Edge, type Node } from '@wireloom/kernel';
import { page, userEvent } from 'vitest/browser';
import { Handle } from '../handle/handle';
import { Wireloom } from '../flow';

@Component({
  imports: [Handle],
  template: '<input value="text" /><wl-handle type="source" position="right" />',
  encapsulation: ViewEncapsulation.None,
})
class Field {}

const template = `<button type="button" class="before">before</button>
  <wire-loom style="width: 800px; height: 500px" [nodeTypes]="types" [(nodes)]="nodes" [(edges)]="edges" />`;

class Diagram {
  readonly types = { field: Field };
  readonly nodes = signal<Node[]>([
    { id: 'a', position: { x: 50, y: 100 }, data: { label: 'A' } },
    { id: 'b', position: { x: 300, y: 250 }, data: { label: 'B' } },
    { id: 'f', type: 'field', position: { x: 500, y: 50 }, data: {} },
  ]);
  readonly edges = signal<Edge[]>([
    { id: 'ab', source: 'a', target: 'b', markerEnd: { type: MarkerType.ArrowClosed } },
  ]);
}

@Component({
  selector: 'app-own-styles',
  imports: [Wireloom],
  template,
  styleUrl: '../../../styles/style.css',
  encapsulation: ViewEncapsulation.ShadowDom,
})
class OwnStyles extends Diagram {}

async function open(type: Type<Diagram>) {
  const fixture = TestBed.createComponent(type);
  const host = fixture.nativeElement as HTMLElement;
  document.body.append(host);
  await fixture.whenStable();
  const root = host.shadowRoot;
  if (!root) throw new Error('There is no shadow root.');
  const get = (selector: string): HTMLElement => {
    const found = root.querySelector<HTMLElement>(selector);
    if (!found) throw new Error(`There is no ${selector}.`);
    return found;
  };
  await expect.poll(() => root.querySelector('.angular-flow__edge-path')).not.toBeNull();
  return { component: fixture.componentInstance, fixture, root, get };
}

beforeEach(() => page.viewport(1000, 800));
afterEach(() => {
  TestBed.resetTestingModule();
  document.body.replaceChildren();
});

describe('<wire-loom> in a shadow root', () => {
  it('has the look of the stylesheet, and arrowheads', async () => {
    const { root, get } = await open(OwnStyles);
    expect(getComputedStyle(get('.angular-flow__node-default')).borderTopWidth).toBe('1px');
    const [, id = ''] = /#([^'")]+)/.exec(get('.angular-flow__edge-path').getAttribute('marker-end') ?? '') ?? [];
    expect(root.getElementById(id)?.localName).toBe('marker');
  });

  it('is reached with Tab, moved with the arrows and emptied with Backspace', async () => {
    const { component, root, get } = await open(OwnStyles);
    const focused = () => root.activeElement?.getAttribute('data-id');
    get('.before').focus();
    await userEvent.keyboard('{Tab}{Tab}');
    expect(focused()).toBe('a');
    await userEvent.keyboard('{Enter}{ArrowDown}{ArrowDown}');
    expect(component.nodes()[0]?.position).toEqual({ x: 50, y: 110 });
    await userEvent.keyboard('{Backspace}');
    await expect.poll(() => component.nodes().map(({ id }) => id)).toEqual(['b', 'f']);
    expect(component.edges()).toEqual([]);
  });

  it('leaves the keys to a field in a node', async () => {
    const { component, root, get } = await open(OwnStyles);
    component.nodes.update((nodes) => nodes.map((node) => ({ ...node, selected: node.id === 'f' })));
    const input = get('input') as HTMLInputElement;
    await userEvent.click(input);
    expect(root.activeElement).toBe(input);
    await userEvent.keyboard('{End}{Backspace}');
    expect(input.value).toBe('tex');
    expect(component.nodes()).toHaveLength(3);
  });
});
