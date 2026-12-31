// The menu in a component with a shadow root, where the page tells of the focus and of a key only that they are
// somewhere in that component.
import { Component, ViewEncapsulation, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Wireloom, type Edge, type Node } from '@wireloom/core';
import { page, userEvent } from 'vitest/browser';
import { WlContextMenu, WlMenu, WlMenuItem } from './public-api';

@Component({
  selector: 'app-shadow',
  imports: [WlContextMenu, WlMenu, WlMenuItem, Wireloom],
  template: `
    <ng-template #all>
      <div wlMenu style="width: 200px">
        <button wlMenuItem="selection.selectAll">Alpha</button>
        <button wlMenuItem (activate)="remove()">Beta</button>
        <button wlMenuItem (activate)="chosen.set('gamma')">Gamma</button>
      </div>
    </ng-template>
    <div style="width: 800px; height: 600px">
      <wire-loom [wlContextMenu]="all" [(nodes)]="nodes" [(edges)]="edges" />
    </div>
    <button type="button" class="beside">beside</button>
  `,
  styleUrl: '../../core/styles/style.css',
  encapsulation: ViewEncapsulation.ShadowDom,
})
class Shadow {
  readonly chosen = signal('');
  readonly nodes = signal<Node[]>([
    { id: 'a', position: { x: 100, y: 100 }, data: { label: 'A' } },
    { id: 'b', position: { x: 400, y: 300 }, data: { label: 'B' } },
  ]);
  readonly edges = signal<Edge[]>([{ id: 'ab', source: 'a', target: 'b' }]);

  remove(): void {
    this.nodes.update((nodes) => nodes.filter(({ id }) => id !== 'a'));
  }
}

async function open() {
  const fixture = TestBed.createComponent(Shadow);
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
  const node = (id: string) => get(`.angular-flow__node[data-id="${id}"]`);
  await expect.poll(() => getComputedStyle(node('a')).visibility).toBe('visible');
  return {
    component: fixture.componentInstance,
    root,
    get,
    node,
    menu: () => root.querySelector<HTMLElement>('[role="menu"]'),
    /** The label of the entry with the focus. */
    focused: () => root.activeElement?.textContent.trim(),
  };
}

const openWithKeys = () => userEvent.keyboard('{Shift>}{F10}{/Shift}');

/** A field with a shadow root of its own, as a web component has it. */
@Component({ selector: 'app-filter', template: '<input />', encapsulation: ViewEncapsulation.ShadowDom })
class Filter {}

@Component({
  selector: 'app-light',
  imports: [Filter, WlContextMenu, WlMenu, WlMenuItem, Wireloom],
  template: `
    <ng-template #all>
      <div wlMenu style="width: 200px">
        <button wlMenuItem (activate)="(0)">Alpha</button>
        <app-filter />
      </div>
    </ng-template>
    <div style="width: 800px; height: 600px">
      <wire-loom [wlContextMenu]="all" [nodes]="nodes" />
    </div>
  `,
  styleUrl: '../../core/styles/style.css',
  encapsulation: ViewEncapsulation.None,
})
class Light {
  readonly nodes: Node[] = [{ id: 'a', position: { x: 100, y: 100 }, data: { label: 'A' } }];
}

beforeEach(() => page.viewport(1000, 800));
afterEach(() => {
  TestBed.resetTestingModule();
  document.body.replaceChildren();
});

describe('a menu in a shadow root', () => {
  it('moves with the arrows, Home, End and letters', async () => {
    const { node, focused } = await open();
    await userEvent.click(node('a'), { button: 'right' });
    await expect.poll(focused).toBe('Alpha');
    const walk: (string | undefined)[] = [];
    for (const key of ['{ArrowDown}', '{ArrowDown}', '{ArrowDown}', '{ArrowUp}', '{Home}', '{End}', 'b']) {
      await userEvent.keyboard(key);
      walk.push(focused());
    }
    expect(walk).toEqual(['Beta', 'Gamma', 'Alpha', 'Gamma', 'Alpha', 'Gamma', 'Beta']);
  });

  it.each(['{Escape}', '{Tab}'])('closes with %s, and the focus goes back', async (key) => {
    const { root, node, menu, focused } = await open();
    node('a').focus();
    await openWithKeys();
    await expect.poll(focused).toBe('Alpha');
    // `Tab` goes on from the node, which is tested without a shadow root. Here it stays, to see where it went.
    if (key === '{Tab}')
      menu()?.addEventListener('keydown', (event) => {
        event.preventDefault();
      });
    await userEvent.keyboard(key);
    expect(menu()).toBeNull();
    expect(root.activeElement).toBe(node('a'));
  });

  it('opens on the focused node, and not in the middle of the component', async () => {
    const { node, menu, focused } = await open();
    node('b').focus();
    await openWithKeys();
    await expect.poll(focused).toBe('Alpha');
    const box = node('b').getBoundingClientRect();
    const at = menu()?.getBoundingClientRect();
    expect(at?.left).toBeCloseTo(box.left + box.width / 2, 0);
    expect(at?.top).toBeCloseTo(box.top + box.height / 2, 0);
  });

  it('chooses with Enter, and leaves the focus on what is there', async () => {
    const { component, root, get, node, menu, focused } = await open();
    node('a').focus();
    await openWithKeys();
    await expect.poll(focused).toBe('Alpha');
    await userEvent.keyboard('{End}{Enter}');
    expect(component.chosen()).toBe('gamma');
    expect(menu()).toBeNull();
    expect(root.activeElement).toBe(node('a'));

    // The entry removes the node the focus went back to.
    await openWithKeys();
    await expect.poll(focused).toBe('Alpha');
    await userEvent.keyboard('{ArrowDown}{Enter}');
    await expect.poll(() => root.activeElement).toBe(get('.angular-flow'));
  });

  it('closes when the focus leaves it, and lets it go', async () => {
    const { root, get, node, menu, focused } = await open();
    await userEvent.click(node('a'), { button: 'right' });
    await expect.poll(focused).toBe('Alpha');
    await userEvent.click(get('.beside'));
    expect(menu()).toBeNull();
    expect(root.activeElement).toBe(get('.beside'));
  });
});

it('a menu stays open, and hears its keys, while the focus is in a shadow root in it', async () => {
  const fixture = TestBed.createComponent(Light);
  const host = fixture.nativeElement as HTMLElement;
  document.body.append(host);
  await fixture.whenStable();
  const node = host.querySelector<HTMLElement>('.angular-flow__node');
  await expect.poll(() => node && getComputedStyle(node).visibility).toBe('visible');
  node?.focus();
  await openWithKeys();
  await expect.poll(() => document.activeElement?.textContent).toBe('Alpha');
  const filter = host.querySelector('app-filter');
  filter?.shadowRoot?.querySelector('input')?.focus();
  await fixture.whenStable();
  expect(document.activeElement).toBe(filter);
  expect(filter?.isConnected).toBe(true);
  await userEvent.keyboard('{Escape}');
  expect(host.querySelector('[role="menu"]')).toBeNull();
  expect(document.activeElement).toBe(node);
});
