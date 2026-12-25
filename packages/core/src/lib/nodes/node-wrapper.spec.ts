import { Component, signal } from '@angular/core';
import { By } from '@angular/platform-browser';
import type { Node } from '@wireloom/kernel';
import {
  FlowDiagnostics,
  FLOW_OVERRIDES,
  WlHandle,
  WlNodeView,
  provideWireloom,
  withMessages,
} from '@wireloom/primitives';
import {
  gridNodes,
  provideFake,
  render,
  renderOnServer,
  testNode,
} from '../../../../primitives/src/lib/testing-internal';
import { Wireloom } from '../flow';
import { NodeTypeRegistry } from '../types/type-registry';
import { NodeWrapper } from './node-wrapper';

@Component({
  selector: 'app-page',
  imports: [Wireloom],
  template: `
    <wire-loom
      id="f"
      [(nodes)]="nodes"
      [nodesDraggable]="on()"
      [elementsSelectable]="on()"
      [nodesConnectable]="on()"
      [nodesFocusable]="on()"
      [disableKeyboardA11y]="!on()"
    />
  `,
})
class Page {
  readonly on = signal(true);
  readonly nodes = signal<Node[]>([testNode('a', 10, 20)]);
}

async function page(...nodes: Node[]) {
  const reported: string[] = [];
  const rendered = await render(Page, [
    {
      provide: FLOW_OVERRIDES,
      useValue: [
        provideFake(FlowDiagnostics, {
          report: (code, message) => reported.push(`${code}: ${message}`),
          log: () => undefined,
        }),
      ],
    },
  ]);
  const { component, element, fixture, host } = rendered;
  const show = async (...next: Node[]) => {
    component.nodes.set(next);
    await fixture.whenStable();
  };
  if (nodes.length > 0) await show(...nodes);
  const node = (id = 'a') => element(`[data-id="${id}"]`);
  return {
    ...rendered,
    reported,
    show,
    node,
    has: (id: string) => host.querySelector(`[data-id="${id}"]`) !== null,
    classes: (id?: string) => [...node(id).classList].sort(),
    /** The attributes without the ones every node has. */
    attributes: (id?: string) =>
      Object.fromEntries(
        [...node(id).attributes]
          .filter(({ name }) => !['class', 'style', 'wlkitnode', 'data-id'].includes(name))
          .map(({ name, value }) => [name, value]),
      ),
    /** What a node shows: its text, and `(target top)` for a handle. */
    content: (id?: string) => {
      const debug = fixture.debugElement.queryAll(By.directive(WlHandle));
      return [...node(id).childNodes]
        .map((child) => {
          const handle = debug.find(({ nativeElement }) => nativeElement === child)?.injector.get(WlHandle);
          if (!handle) return child.nodeType === 8 ? '' : (child.textContent ?? '').trim();
          return `(${handle.type()} ${handle.position()}${handle.connectable() ? '' : ' off'})`;
        })
        .filter(Boolean)
        .join(' ');
    },
  };
}

describe('the element of a node', () => {
  it('is wlNodeView for a node of the array', async () => {
    const { fixture } = await page();
    const wrapper = fixture.debugElement.query(By.directive(NodeWrapper));
    expect(wrapper.injector.get(WlNodeView).id()).toBe('a');
  });

  it('has the classes of upstream', async () => {
    const { classes, show } = await page();
    const always = ['angular-flow__node', 'wl-node'];
    expect(classes()).toEqual(
      [...always, 'angular-flow__node-default', 'connectable', 'draggable', 'nopan', 'selectable'].sort(),
    );
    await show(
      testNode('a', 0, 0, {
        type: 'group',
        class: 'one  two',
        className: 'three',
        selected: true,
        dragging: true,
        selectable: false,
      }),
      testNode('b', 0, 0, { parentId: 'a', draggable: false, connectable: false }),
    );
    expect(classes()).toEqual(
      [
        ...always,
        ...['angular-flow__node-group', 'one', 'two', 'three', 'selected', 'dragging', 'parent'],
        ...['draggable', 'nopan', 'connectable'],
      ].sort(),
    );
    expect(classes('b')).toEqual([...always, 'angular-flow__node-default', 'selectable'].sort());
    await show(testNode('a', 0, 0, { class: 'two' }));
    expect(classes()).toContain('two');
    expect(classes()).not.toContain('one');
    expect(classes()).not.toContain('angular-flow__node-group');
  });

  it('does not work the classes and attributes out again for a node that only moves', async () => {
    const { classes, show } = await page();
    const split = vi.fn(() => ['mine']);
    const name = { split } as unknown as string;
    await show(testNode('a', 0, 0, { class: name }));
    expect(split).toHaveBeenCalledTimes(1);
    await show(testNode('a', 5, 5, { class: name, selected: true, measured: { width: 9, height: 9 } }));
    expect(split).toHaveBeenCalledTimes(1);
    await show(testNode('a', 5, 5, { class: name, draggable: false }));
    expect(split).toHaveBeenCalledTimes(2);
    expect(classes()).toContain('mine');
    expect(classes()).not.toContain('nopan');
  });

  it('asks the node first and the option second', async () => {
    const { attributes, classes, component, fixture, show } = await page();
    component.on.set(false);
    await fixture.whenStable();
    expect(classes()).toEqual(['angular-flow__node', 'angular-flow__node-default', 'wl-node']);
    expect(attributes()).toEqual({ 'data-testid': 'wl__node-a', 'aria-roledescription': 'node' });
    await show(testNode('a', 0, 0, { draggable: true, selectable: true, connectable: true, focusable: true }));
    expect(classes()).toEqual(expect.arrayContaining(['draggable', 'selectable', 'connectable', 'nopan']));
    expect(attributes()).toMatchObject({ tabindex: '0', role: 'group' });
  });

  it('has the attributes of upstream, then those of the node', async () => {
    const { attributes, show } = await page();
    const always = {
      'data-testid': 'wl__node-a',
      'aria-roledescription': 'node',
      'aria-describedby': 'angular-flow__node-desc-f',
    };
    expect(attributes()).toEqual({ ...always, role: 'group', tabindex: '0', 'aria-label': 'a' });
    await show(
      testNode('a', 0, 0, {
        ariaLabel: 'Task A',
        ariaRole: 'button',
        domAttributes: { title: 'tip', 'aria-roledescription': 'task', onclick: 'alert(1)' },
      }),
    );
    expect(attributes()).toEqual({
      ...always,
      role: 'button',
      tabindex: '0',
      title: 'tip',
      'aria-label': 'Task A',
      'aria-roledescription': 'task',
    });
    await show(testNode('a', 0, 0, { focusable: false }));
    expect(attributes()).toEqual(always);
  });

  it('is named by its label, else by its id, and has no name without a role', async () => {
    const { attributes, show } = await page();
    const name = async (node: Partial<Node>): Promise<string | undefined> => {
      await show({ ...testNode('a', 0, 0), ...node });
      return attributes()['aria-label'];
    };
    expect(await name({ data: { label: 'Draft' } })).toBe('Draft');
    expect(await name({ data: { label: 'Review' } })).toBe('Review');
    expect(await name({ data: { label: '' } })).toBe('Node a');
    expect(await name({ data: { label: { text: 'no string' } } })).toBe('Node a');
    expect(await name({ data: { label: 'Draft' }, ariaLabel: 'Step 1' })).toBe('Step 1');
    expect(await name({ data: { label: 'Draft' }, focusable: false })).toBeUndefined();
    expect(await name({ data: { label: 'Draft' }, focusable: false, ariaRole: 'img' })).toBe('Draft');
  });

  it('takes its texts from the messages', async () => {
    @Component({
      imports: [Wireloom],
      template: '<wire-loom [nodes]="nodes" [ariaLabelConfig]="labels()" />',
      providers: [provideWireloom(withMessages({ 'node.ariaRoleDescription': 'Knoten' }))],
    })
    class Translated {
      readonly nodes: Node[] = [{ id: 'a', position: { x: 0, y: 0 }, data: {} }];
      readonly labels = signal({ 'node.ariaLabel': ({ id }: { id: string }) => `Knoten ${id}` });
    }
    const { component, element, fixture } = await render(Translated);
    const texts = () =>
      ['aria-label', 'aria-roledescription'].map((name) => element('[data-id="a"]').getAttribute(name));
    expect(texts()).toEqual(['Knoten a', 'Knoten']);
    component.labels.set({ 'node.ariaLabel': ({ id }) => `Schritt ${id}` });
    await fixture.whenStable();
    expect(texts()).toEqual(['Schritt a', 'Knoten']);
  });

  it('has the style and the size of the node', async () => {
    const { node, show } = await page(testNode('a', 10, 20, { style: { backgroundColor: 'red', width: 5 } }));
    const { style } = node();
    expect([style.transform, style.backgroundColor, style.width, style.height, style.visibility]).toEqual([
      'translate(10px, 20px)',
      'red',
      '100px',
      '40px',
      '',
    ]);
    await show({ id: 'a', position: { x: 1, y: 2 }, data: {} });
    expect([style.backgroundColor, style.width, style.visibility]).toEqual(['', '', 'hidden']);
  });

  it('is not there while the node is hidden', async () => {
    const { has, show } = await page(testNode('a', 0, 0), testNode('b', 0, 0, { hidden: true }));
    expect([has('a'), has('b')]).toEqual([true, false]);
    await show(testNode('a', 0, 0, { hidden: true }), testNode('b', 0, 0));
    expect([has('a'), has('b')]).toEqual([false, true]);
  });
});

describe('the built-in types', () => {
  it('show the label and the handles of upstream', async () => {
    const { content, classes, show } = await page(
      testNode('a', 0, 0),
      ...['input', 'output', 'group'].map((type) => testNode(type, 0, 0, { type })),
      { ...testNode('bare', 0, 0), data: {} },
    );
    expect(['a', 'input', 'output', 'group', 'bare'].map(content)).toEqual([
      '(target top) a (source bottom)',
      'input (source bottom)',
      '(target top) output',
      '',
      '(target top) (source bottom)',
    ]);
    for (const type of ['input', 'output', 'group']) expect(classes(type)).toContain(`angular-flow__node-${type}`);
    await show(testNode('a', 0, 0, { type: 'input', data: { label: 7 } }));
    expect(content()).toBe('7 (source bottom)');
    await show(testNode('a', 0, 0, { sourcePosition: 'right', targetPosition: 'left', connectable: false }));
    expect(content()).toBe('(target left off) a (source right off)');
  });

  it('are looked up once for all nodes of a type', async () => {
    const resolve = vi.spyOn(NodeTypeRegistry.prototype, 'resolve');
    const { show } = await page();
    resolve.mockClear();
    await show(...gridNodes(20).map((node, i) => ({ ...node, type: i % 2 ? 'input' : 'output' })));
    expect(resolve.mock.calls.map(([type]) => type).sort()).toEqual(['input', 'output']);
  });

  it('fall back to default for a type nobody has registered, and say so', async () => {
    const { classes, content, reported } = await page(testNode('a', 0, 0, { type: 'nobody' }));
    expect(content()).toBe('(target top) a (source bottom)');
    expect(classes()).toContain('angular-flow__node-default');
    expect(classes()).not.toContain('angular-flow__node-nobody');
    expect(reported).toEqual(['003: Node type "nobody" not found. Using fallback type "default".']);
  });
});

@Component({
  selector: 'app-server',
  imports: [Wireloom],
  template: '<wire-loom [nodes]="nodes" />',
})
class ServerPage {
  readonly nodes: Node[] = [
    testNode('sized', 10, 20, { style: 'color: red', class: 'mine', data: { label: 'Hello' } }),
    { id: 'unsized', position: { x: 30, y: 40 }, data: {} },
    testNode('hidden', 0, 0, { hidden: true }),
  ];
}

describe('the server', () => {
  it('renders every node at its place, visible when its size is known, and touches nothing of a browser', async () => {
    const html = await renderOnServer(ServerPage);
    const [sized = '', unsized = '', ...more] = html.match(/<div[^>]*angular-flow__node [^>]*>/g) ?? [];
    expect(more).toEqual([]);
    expect(sized).toMatch(/translate\(10px, ?20px\)/);
    expect(sized).toMatch(/color:\s*red/);
    expect(sized).toMatch(/data-id="sized"/);
    expect(sized).toMatch(/class="[^"]*mine/);
    expect(sized).not.toMatch(/visibility/);
    expect(unsized).toMatch(/translate\(30px, ?40px\)/);
    expect(unsized).toMatch(/visibility:\s*hidden/);
    expect(html).toContain('Hello');
  });
});
