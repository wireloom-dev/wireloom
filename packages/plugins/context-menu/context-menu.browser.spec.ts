import { ApplicationRef, Component, ViewEncapsulation, signal, type Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { bootstrapApplication, provideClientHydration, type BootstrapContext } from '@angular/platform-browser';
import { provideServerRendering, renderApplication } from '@angular/platform-server';
import {
  FlowProvider,
  Wireloom,
  provideFlowCommand,
  provideWireloom,
  withKeymap,
  type Edge,
  type Node,
} from '@wireloom/core';
import { WlFlow, WlPane, WlPortalOutlet, WlViewport, injectFlow, type FlowCommand } from '@wireloom/primitives';
import { page, userEvent } from 'vitest/browser';
import { WlContextMenu, WlMenu, WlMenuItem, type ContextMenuTarget } from './public-api';

const ran: unknown[] = [];
const allowed = signal(true);
const record: FlowCommand<unknown, void> = {
  id: 'tasks.record',
  execute: (input) => void ran.push(input),
  canExecute: () => allowed(),
};
const remove: FlowCommand<ContextMenuTarget, void> = {
  id: 'tasks.remove',
  execute: ({ nodes, edges }) => {
    void injectFlow().deleteElements({ nodes: nodes.map((id) => ({ id })), edges: edges.map((id) => ({ id })) });
  },
};

const graph = (suffix = ''): { nodes: Node[]; edges: Edge[] } => ({
  nodes: [
    { id: `a${suffix}`, position: { x: 100, y: 100 }, data: { label: 'A' } },
    { id: `b${suffix}`, position: { x: 400, y: 300 }, data: { label: 'B' } },
  ],
  edges: [{ id: `ab${suffix}`, source: `a${suffix}`, target: `b${suffix}` }],
});

const menus = `
  <ng-template #all>
    <div wlMenu #menu="wlMenu" [attr.aria-label]="menu.target().kind + ' menu'" class="menu" style="width: 200px">
      <button wlMenuItem="tasks.record">Alpha</button>
      <button wlMenuItem="selection.selectAll">Beta</button>
      <div role="separator"></div>
      <button wlMenuItem="tasks.remove">Remove</button>
      <button wlMenuItem wlMenuDisabled>Gamma</button>
      <button wlMenuItem (activate)="chosen = $event.kind">Delta</button>
    </div>
  </ng-template>`;

const imports = [WlContextMenu, WlMenu, WlMenuItem, Wireloom];
const commands = [
  provideWireloom(withKeymap({ 'Mod+b': 'tasks.record' })),
  provideFlowCommand(record),
  provideFlowCommand(remove),
];

class Base {
  readonly nodes = signal(graph().nodes);
  readonly edges = signal(graph().edges);
  readonly viewport = signal({ x: 0, y: 0, zoom: 1 });
  chosen = '';
  readonly shown = signal(true);
  readonly panOnDrag = signal<boolean | number[]>(true);
}

@Component({
  selector: 'app-root',
  imports,
  providers: commands,
  template:
    menus +
    `<div style="width: 800px; height: 600px">
      @if (shown()) {
        <wire-loom [wlContextMenu]="all" [(nodes)]="nodes" [(edges)]="edges" [(viewport)]="viewport" [panOnDrag]="panOnDrag()" />
      }
    </div>
    <button type="button" class="outside">outside</button>`,
  styleUrl: '../../core/styles/style.css',
  encapsulation: ViewEncapsulation.None,
})
class Page extends Base {}

@Component({
  selector: 'app-root',
  imports: [...imports, FlowProvider],
  providers: commands,
  template:
    menus +
    `<div style="width: 800px; height: 600px">
      <wl-flow-provider [wlContextMenu]="all">
        <wire-loom [(nodes)]="nodes" [(edges)]="edges" />
      </wl-flow-provider>
    </div>
    `,
})
class OnProvider extends Base {}

@Component({
  selector: 'app-root',
  imports: [WlContextMenu, WlFlow, WlMenu, WlMenuItem, WlPane, WlPortalOutlet, WlViewport],
  providers: commands,
  template:
    menus +
    `<div wlFlow [wlContextMenu]="{ pane: all }" style="position: relative; width: 800px; height: 600px">
      <div wlPane style="position: absolute; inset: 0"><div wlViewport></div></div>
      <div wlPortalOutlet="root"></div>
    </div>
    `,
})
class Headless {
  chosen = '';
}

@Component({
  selector: 'app-root',
  imports,
  providers: commands,
  template:
    menus +
    `@for (graph of graphs; track $index) {
      <div style="width: 800px; height: 600px">
        <wire-loom [wlContextMenu]="all" [nodes]="graph.nodes" [edges]="graph.edges" />
      </div>
    }
    `,
  styleUrl: '../../core/styles/style.css',
  encapsulation: ViewEncapsulation.None,
})
class TwoFlows extends Base {
  readonly graphs = [graph(), graph('2')];
}

const menu = () => document.querySelector<HTMLElement>('[role="menu"]');
const items = () => [...document.querySelectorAll<HTMLButtonElement>('[role="menuitem"]')];
const item = (name: string) => {
  const found = items().find((one) => one.textContent.trim().startsWith(name));
  if (!found) throw new Error(`There is no entry ${name}.`);
  return found;
};
/** The element a test knows is there. */
function get(selector: string, within: ParentNode = document): HTMLElement {
  const found = within.querySelector<HTMLElement>(selector);
  if (!found) throw new Error(`There is no ${selector}.`);
  return found;
}
const nodeOf = (id: string) => document.querySelector<HTMLElement>(`.angular-flow__node[data-id="${id}"]`);
const node = (id: string) => get(`.angular-flow__node[data-id="${id}"]`);
const edge = () => get('.angular-flow__edge[data-id="ab"]');
const pane = () => get('.angular-flow__pane');
const flowRect = () => get('.angular-flow').getBoundingClientRect();
/** The label of the entry with the focus, without its key. */
const focused = () => document.activeElement?.firstChild?.textContent?.trim();

async function open<T>(page: Type<T>) {
  const fixture = TestBed.createComponent(page);
  document.body.append(fixture.nativeElement as HTMLElement);
  await fixture.whenStable();
  // Measured and shown: a node that is not cannot be focused, and an edge is not there yet.
  const root = fixture.nativeElement as HTMLElement;
  if (root.querySelector('wire-loom')) {
    await expect.poll(() => root.querySelector('.angular-flow__edge-interaction')).not.toBeNull();
    await expect.poll(() => getComputedStyle(get('.angular-flow__node', root)).visibility).toBe('visible');
  }
  return fixture;
}

/** A right click at a point of an element, with real input. */
async function rightClick(target: Element, x?: number, y?: number): Promise<void> {
  await userEvent.click(target, {
    button: 'right',
    ...(x !== undefined && y !== undefined ? { position: { x, y } } : {}),
  });
}

const settled = () => expect.poll(() => document.activeElement?.getAttribute('role')).toBe('menuitem');

beforeEach(async () => {
  await page.viewport(1000, 800);
  ran.length = 0;
  allowed.set(true);
});
afterEach(() => {
  TestBed.resetTestingModule();
  document.body.replaceChildren();
});

describe('the pointer', () => {
  it('opens a menu for a node, and gives the command the node and not the selection', async () => {
    const fixture = await open(Page);
    await userEvent.click(node('b'));
    await rightClick(node('a'));
    await settled();
    expect(menu()?.getAttribute('aria-label')).toBe('node menu');
    expect(fixture.componentInstance.nodes().map(({ selected }) => selected === true)).toEqual([false, true]);
    await userEvent.click(item('Alpha'));
    expect(ran).toEqual([{ kind: 'node', nodes: ['a'], edges: [], position: expect.any(Object) as unknown }]);
    expect(menu()).toBeNull();
    expect(document.activeElement).toBe(node('a'));
  });

  it('opens a menu for an edge, the pane and the selection', async () => {
    const fixture = await open(Page);
    await rightClick(get('.angular-flow__edge-interaction'));
    await settled();
    await userEvent.click(item('Alpha'));
    await rightClick(pane(), 600, 100);
    await settled();
    await userEvent.click(item('Alpha'));
    expect(ran).toEqual([
      expect.objectContaining({ kind: 'edge', nodes: [], edges: ['ab'] }),
      expect.objectContaining({ kind: 'pane', nodes: [], edges: [], position: { x: 600, y: 100 } }),
    ]);

    ran.length = 0;
    // A box around both nodes, and the menu of that box.
    await userEvent.keyboard('{Shift>}');
    await userEvent.dragAndDrop(pane(), pane(), {
      sourcePosition: { x: 50, y: 50 },
      targetPosition: { x: 700, y: 500 },
    });
    await userEvent.keyboard('{/Shift}');
    await expect.poll(() => document.querySelector('.angular-flow__nodesselection-rect')).not.toBeNull();
    await rightClick(get('.angular-flow__nodesselection-rect'));
    await settled();
    expect(menu()?.getAttribute('aria-label')).toBe('selection menu');
    await userEvent.click(item('Alpha'));
    expect(ran).toEqual([expect.objectContaining({ kind: 'selection', nodes: ['a', 'b'], edges: ['ab'] })]);
    expect(fixture.componentInstance.nodes().every(({ selected }) => selected)).toBe(true);
  });

  it('opens the menu of the pane where the right button pans, when it was no drag', async () => {
    const fixture = await open(Page);
    fixture.componentInstance.panOnDrag.set([1, 2]);
    await fixture.whenStable();
    await rightClick(pane(), 600, 100);
    await settled();
    expect(get('[role="menu"]').getAttribute('aria-label')).toBe('pane menu');
    await userEvent.keyboard('{Escape}');
    // The menu was opened from nothing: the focus goes to the flow.
    expect(document.activeElement).toBe(get('.angular-flow'));
  });

  it('moves with a second right click', async () => {
    await open(Page);
    await rightClick(node('a'));
    await settled();
    const first = menu()?.getBoundingClientRect();
    await rightClick(node('b'));
    await settled();
    expect(document.querySelectorAll('[role="menu"]')).toHaveLength(1);
    expect(menu()?.getBoundingClientRect().left).toBeGreaterThan(first?.left ?? Infinity);
    await userEvent.keyboard('{Escape}');
    expect(document.activeElement).toBe(node('b'));
  });

  it('opens no menu of the browser on the menu', async () => {
    await open(Page);
    await rightClick(node('a'));
    await settled();
    const event = new MouseEvent('contextmenu', { bubbles: true, cancelable: true, button: 2 });
    item('Alpha').dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
    expect(menu()).not.toBeNull();
  });

  it('chooses nothing with a disabled entry, and tells (activate) of the others', async () => {
    const fixture = await open(Page);
    allowed.set(false);
    await rightClick(node('a'));
    await settled();
    expect(item('Alpha').getAttribute('aria-disabled')).toBe('true');
    expect(item('Gamma').getAttribute('aria-disabled')).toBe('true');
    await userEvent.click(item('Alpha'), { force: true });
    await userEvent.click(item('Gamma'), { force: true });
    expect(ran).toEqual([]);
    expect(menu()).not.toBeNull();
    allowed.set(true);
    await fixture.whenStable();
    expect(item('Alpha').hasAttribute('aria-disabled')).toBe(false);
    await userEvent.click(item('Delta'));
    expect(fixture.componentInstance.chosen).toBe('node');
  });

  it('shows the key bound to the command of an entry', async () => {
    await open(Page);
    await rightClick(node('a'));
    await settled();
    expect(item('Alpha').querySelector('kbd')?.textContent).toMatch(/^(Ctrl\+B|⌘B)$/);
    expect(item('Alpha').getAttribute('aria-keyshortcuts')).toMatch(/^(Control|Meta)\+B$/);
    expect(item('Beta').querySelector('kbd')).toBeNull();
    expect(item('Alpha').querySelector('kbd')?.getAttribute('aria-hidden')).toBe('true');
  });
});

describe('the keyboard', () => {
  it.each(['{Shift>}{F10}{/Shift}', '{ContextMenu}'])(
    'opens the menu of the focused node and of the focused edge with %s',
    async (keys) => {
      await open(Page);
      node('a').focus();
      await userEvent.keyboard(keys);
      await settled();
      expect(menu()?.getAttribute('aria-label')).toBe('node menu');
      expect(focused()).toBe('Alpha');
      await userEvent.keyboard('{Escape}');
      expect(menu()).toBeNull();
      expect(document.activeElement).toBe(node('a'));

      edge().focus();
      await userEvent.keyboard(keys);
      await settled();
      expect(menu()?.getAttribute('aria-label')).toBe('edge menu');
      await userEvent.keyboard('{Escape}');
      expect(document.activeElement).toBe(edge());
    },
  );

  it('opens the menu of the focused selection', async () => {
    await open(Page);
    await userEvent.keyboard('{Shift>}');
    await userEvent.dragAndDrop(pane(), pane(), {
      sourcePosition: { x: 50, y: 50 },
      targetPosition: { x: 700, y: 500 },
    });
    await userEvent.keyboard('{/Shift}');
    await expect.poll(() => document.querySelector('.angular-flow__nodesselection-rect')).not.toBeNull();
    get('.angular-flow__nodesselection-rect').focus();
    await userEvent.keyboard('{ContextMenu}');
    await settled();
    expect(get('[role="menu"]').getAttribute('aria-label')).toBe('selection menu');
  });

  it('leaves the keys of a field, and of a kind without a template, to the browser', async () => {
    const fixture = await open(Page);
    const field = node('a').appendChild(document.createElement('input'));
    field.focus();
    await userEvent.keyboard('{Shift>}{F10}{/Shift}');
    expect(document.activeElement).toBe(field);
    fixture.componentInstance.shown.set(false);
    await fixture.whenStable();
    await open(Headless);
    const flow = get('.wl-flow');
    flow.tabIndex = 0;
    flow.focus();
    await userEvent.keyboard('{F10}');
    expect(menu()).toBeNull();
  });

  it('moves with the arrows, Home, End and letters, and keeps one tab stop', async () => {
    const fixture = await open(Page);
    node('a').focus();
    await userEvent.keyboard('{Shift>}{F10}{/Shift}');
    await settled();
    const walk: (string | undefined)[] = [];
    for (const key of ['ArrowDown', 'ArrowDown', 'ArrowDown', 'ArrowDown', 'ArrowDown', 'ArrowUp', 'Home', 'End']) {
      await userEvent.keyboard(`{${key}}`);
      walk.push(focused());
    }
    expect(walk).toEqual(['Beta', 'Remove', 'Gamma', 'Delta', 'Alpha', 'Delta', 'Alpha', 'Delta']);
    await userEvent.keyboard('g');
    expect(focused()).toBe('Gamma');
    await userEvent.keyboard('a');
    expect(focused()).toBe('Alpha');
    await userEvent.keyboard('z');
    expect(focused()).toBe('Alpha');
    await fixture.whenStable();
    expect(items().map((one) => one.tabIndex)).toEqual([0, -1, -1, -1, -1]);
    // The arrows moved no node, and the keys of the flow did nothing.
    expect(fixture.componentInstance.nodes()[0]?.position).toEqual({ x: 100, y: 100 });
    await userEvent.keyboard('{Enter}');
    expect(ran).toEqual([expect.objectContaining({ kind: 'node', nodes: ['a'] })]);
    expect(document.activeElement).toBe(node('a'));
  });

  it('activates with Space, and Tab closes the menu', async () => {
    await open(Page);
    node('a').focus();
    await userEvent.keyboard('{ContextMenu}');
    await settled();
    await userEvent.keyboard(' ');
    expect(ran).toHaveLength(1);
    await userEvent.keyboard('{ContextMenu}');
    await settled();
    await userEvent.keyboard('{Tab}');
    expect(menu()).toBeNull();
  });

  it('puts the focus on the flow when the element of the menu is gone', async () => {
    await open(Page);
    node('a').focus();
    await userEvent.keyboard('{ContextMenu}');
    await settled();
    await userEvent.keyboard('r{Enter}');
    await expect.poll(() => nodeOf('a')).toBeNull();
    expect(menu()).toBeNull();
    expect(document.activeElement).toBe(document.querySelector('.angular-flow'));
  });
});

describe('when it closes', () => {
  it.each(['pane', 'outside', 'node'])('closes on a press on the %s', async (where) => {
    await open(Page);
    await rightClick(node('a'));
    await settled();
    const target = { pane: pane(), outside: get('.outside'), node: node('b') }[where as 'pane'];
    await userEvent.click(target, where === 'pane' ? { position: { x: 700, y: 50 } } : {});
    await expect.poll(menu).toBeNull();
  });

  it.each([
    ['a pan', { x: 10, y: 0, zoom: 1 }],
    ['a zoom', { x: 0, y: 0, zoom: 1.5 }],
  ])('closes on %s', async (_, viewport) => {
    const fixture = await open(Page);
    await rightClick(node('a'));
    await settled();
    fixture.componentInstance.viewport.set(viewport);
    await expect.poll(menu).toBeNull();
  });

  it('leaves the viewport where it was moved to, when the menu was opened from the keyboard', async () => {
    const fixture = await open(Page);
    node('a').focus();
    await userEvent.keyboard('{ContextMenu}');
    await settled();
    fixture.componentInstance.viewport.set({ x: -2000, y: 0, zoom: 1 });
    await expect.poll(menu).toBeNull();
    await fixture.whenStable();
    expect(fixture.componentInstance.viewport()).toEqual({ x: -2000, y: 0, zoom: 1 });
  });

  it('closes on the wheel over the flow', async () => {
    await open(Page);
    await rightClick(node('a'));
    await settled();
    await userEvent.wheel(pane(), { delta: { y: 100 } });
    await expect.poll(menu).toBeNull();
  });

  it('closes when the node is deleted or hidden, and leaves a menu about another', async () => {
    const fixture = await open(Page);
    await rightClick(node('a'));
    await settled();
    fixture.componentInstance.nodes.update((nodes) => nodes.filter(({ id }) => id !== 'b'));
    await fixture.whenStable();
    expect(menu()).not.toBeNull();
    fixture.componentInstance.nodes.update((nodes) => nodes.map((one) => ({ ...one, hidden: true })));
    await expect.poll(menu).toBeNull();
    fixture.componentInstance.nodes.set(graph().nodes);
    await expect.poll(() => nodeOf('a')?.offsetWidth).toBeGreaterThan(0);
    await rightClick(node('a'));
    await settled();
    fixture.componentInstance.nodes.set([]);
    await expect.poll(menu).toBeNull();
  });

  it('closes when the flow is destroyed', async () => {
    const fixture = await open(Page);
    await rightClick(node('a'));
    await settled();
    fixture.componentInstance.shown.set(false);
    await fixture.whenStable();
    expect(menu()).toBeNull();
  });
});

describe('where it is', () => {
  it.each([
    [0.5, 'ltr'],
    [2, 'ltr'],
    [0.5, 'rtl'],
    [2, 'rtl'],
  ] as const)('stays inside the flow near every border at zoom %s, %s', async (zoom, direction) => {
    document.body.dir = direction;
    const fixture = await open(Page);
    fixture.componentInstance.viewport.set({ x: 0, y: 0, zoom });
    await fixture.whenStable();
    for (const [x, y] of [
      [3, 3],
      [400, 3],
      [797, 3],
      [797, 300],
      [797, 597],
      [400, 597],
      [3, 597],
      [3, 300],
    ] as const) {
      const event = new MouseEvent('contextmenu', {
        bubbles: true,
        cancelable: true,
        clientX: flowRect().left + x,
        clientY: flowRect().top + y,
        button: 2,
      });
      pane().dispatchEvent(event);
      await settled();
      const box = get('[role="menu"]').getBoundingClientRect();
      const flow = flowRect();
      expect(box.left, `left at ${String(x)},${String(y)}`).toBeGreaterThanOrEqual(flow.left - 0.5);
      expect(box.top).toBeGreaterThanOrEqual(flow.top - 0.5);
      expect(box.right).toBeLessThanOrEqual(flow.right + 0.5);
      expect(box.bottom).toBeLessThanOrEqual(flow.bottom + 0.5);
      // Nothing of the flow covers it.
      expect(menu()?.contains(document.elementFromPoint(box.left + 5, box.top + 5))).toBe(true);
      expect(menu()?.dir).toBe(direction);
      await userEvent.keyboard('{Escape}');
    }
    document.body.removeAttribute('dir');
  });

  it('opens at the pointer, to its left in a right-to-left page', async () => {
    document.body.dir = 'rtl';
    await open(Page);
    await rightClick(pane(), 400, 100);
    await settled();
    expect(menu()?.getBoundingClientRect().right).toBeCloseTo(flowRect().left + 400, 0);
    document.body.removeAttribute('dir');
  });
});

describe('other flows', () => {
  it('has one menu in the flow that was asked, with two on a page', async () => {
    await page.viewport(1000, 1400);
    await open(TwoFlows);
    const [one, two] = [...document.querySelectorAll<HTMLElement>('.angular-flow')] as [HTMLElement, HTMLElement];
    await rightClick(get('[data-id="a"]', one));
    await settled();
    await userEvent.keyboard('{ArrowDown}');
    expect(focused()).toBe('Beta');
    await rightClick(get('[data-id="b2"]', two));
    await settled();
    expect(document.querySelectorAll('[role="menu"]')).toHaveLength(1);
    expect(two.contains(menu())).toBe(true);
    await userEvent.keyboard('{Enter}');
    expect(ran).toEqual([expect.objectContaining({ nodes: ['b2'] })]);
  });

  it('works on wl-flow-provider', async () => {
    await open(OnProvider);
    await rightClick(node('a'));
    await settled();
    await userEvent.click(item('Remove'));
    await expect.poll(() => nodeOf('a')).toBeNull();
  });

  it('works headless, and leaves a kind without a template to the browser', async () => {
    await open(Headless);
    const flow = get('.wl-flow');
    await rightClick(flow, 100, 100);
    await settled();
    await userEvent.click(item('Alpha'));
    expect(ran).toEqual([expect.objectContaining({ kind: 'pane' })]);
  });
});

describe('the server', () => {
  it('renders no menu and hydrates without a mismatch', async () => {
    const providers = [provideClientHydration()];
    const html = await renderApplication(
      (context: BootstrapContext) =>
        bootstrapApplication(Page, { providers: [provideServerRendering(), ...providers] }, context),
      { document: '<html><head></head><body><app-root></app-root></body></html>', url: '/' },
    );
    expect(html).not.toContain('role="menu"');
    const parsed = new DOMParser().parseFromString(html, 'text/html');
    document.body.replaceChildren(...[...parsed.body.childNodes].map((child) => document.importNode(child, true)));
    const errors = vi.spyOn(console, 'error');
    const app = await bootstrapApplication(Page, { providers });
    await app.injector.get(ApplicationRef).whenStable();
    await expect.poll(() => getComputedStyle(node('a')).visibility).toBe('visible');
    node('a').focus();
    await userEvent.keyboard('{ContextMenu}');
    await settled();
    expect(errors).not.toHaveBeenCalled();
    app.destroy();
    errors.mockRestore();
  });
});
