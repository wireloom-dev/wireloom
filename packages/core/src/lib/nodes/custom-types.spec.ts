import { Component, Directive, DestroyRef, inject, input, isDevMode, signal, viewChild } from '@angular/core';
import { By } from '@angular/platform-browser';
import type { Node } from '@wireloom/kernel';
import {
  FLOW_OVERRIDES,
  FlowDiagnostics,
  InputPipeline,
  injectFlowEvent,
  injectNodeContext,
  injectNodeId,
  provideNodeBehavior,
} from '@wireloom/primitives';
import {
  RenderCounter,
  SampleDriver,
  FakeClock,
  provideFake,
  render,
  targetOf,
  testNode,
} from '../../../../primitives/src/lib/testing-internal';
import { Wireloom } from '../flow';
import { NodeTypeRegistry, provideNodeTypes, type NodeTypes } from '../types/type-registry';
import { NodeRenderer } from './node-renderer';
import { NodeWrapper } from './node-wrapper';
import { WlNodeType } from './index';

const renders = new RenderCounter();
const log: string[] = [];

/** Reads its data only. */
@Component({ selector: 'app-task', template: '{{ renders.count(id()) }}<b>{{ data()["label"] }}</b>' })
class Task {
  protected readonly renders = renders;
  protected readonly id = injectNodeId();
  readonly data = input.required<Record<string, unknown>>();
  constructor() {
    const id = this.id();
    log.push(`create ${id}`);
    inject(DestroyRef).onDestroy(() => log.push(`destroy ${id}`));
  }
}

/** Declares every kind of property, one that no node has, and an alias. */
@Component({
  selector: 'app-wide',
  template: '{{ id() }} {{ type() }} {{ selected() }} {{ x() }} {{ isConnectable() }} {{ other() }}',
})
class Wide {
  readonly id = input.required<string>();
  readonly type = input('');
  readonly selected = input(false);
  // eslint-disable-next-line @angular-eslint/no-input-rename -- the public name is what counts, which this proves
  readonly x = input(0, { alias: 'positionAbsoluteX' });
  readonly isConnectable = input(false);
  readonly other = input('unset');
}

/** A child of a template. */
@Directive({ selector: '[appProbe]' })
class Probe {
  readonly node = injectNodeContext();
}

/** The looks of an application in a component of their own, which does not read the nodes. */
@Component({
  selector: 'app-looks',
  imports: [WlNodeType],
  template: `<ng-template wlNodeType="quiet" let-node
    >{{ renders.count(node.id) }}{{ node.data['label'] }}</ng-template
  >`,
})
class Looks {
  protected readonly renders = renders;
}

@Component({
  imports: [Looks, Probe, Wireloom, WlNodeType],
  template: `
    <wire-loom [(nodes)]="nodes" [nodeTypes]="types()">
      <app-looks />
      @if (withTemplate()) {
        <ng-template wlNodeType="note" [wlNodeTypeOf]="nodes()" let-node let-data="data" let-selected="selected">
          {{ renders.count(node.id) }}
          <i appProbe>{{ node.data['label'] }} {{ data['label'] }} {{ selected }}</i>
        </ng-template>
      }
    </wire-loom>
  `,
})
class Page {
  protected readonly renders = renders;
  readonly types = signal<NodeTypes>({ task: Task, wide: Wide });
  readonly withTemplate = signal(true);
  readonly nodes = signal<Node[]>(['a', 'b', 'c'].map((id, i) => testNode(id, i * 200, 0, { type: 'task' })));
}

/** The hook of Angular's developer tools: it hears each template that runs, with its component. */
const { ɵsetProfiler: listen } = (
  globalThis as unknown as { ng: { ɵsetProfiler: (hear: (event: number, view: unknown) => void) => () => void } }
).ng;
const TEMPLATE_UPDATE = 2;

async function page(...nodes: Node[]) {
  log.length = 0;
  const reported: string[] = [];
  const diagnostics = provideFake(FlowDiagnostics, {
    report: (code, message) => reported.push(`${code}: ${message}`),
    log: () => undefined,
  });
  const rendered = await render(Page, [{ provide: FLOW_OVERRIDES, useValue: [diagnostics] }]);
  const { component, element, fixture } = rendered;
  const update = async (change: (nodes: Node[]) => Node[]) => {
    component.nodes.update(change);
    await fixture.whenStable();
  };
  if (nodes.length > 0) await update(() => nodes);
  renders.take();
  return {
    ...rendered,
    reported,
    update,
    /** How often the view of the list and of each node that is there now run during an action. */
    viewRuns: async (action: () => Promise<void>) => {
      const names = new Map<unknown, string>();
      for (const { componentInstance } of fixture.debugElement.queryAll(By.directive(NodeRenderer))) {
        names.set(componentInstance, 'list');
      }
      for (const { componentInstance, attributes } of fixture.debugElement.queryAll(By.directive(NodeWrapper))) {
        names.set(componentInstance, attributes['data-id'] ?? '');
      }
      const runs = new RenderCounter();
      const stop = listen((event, view) => {
        const name = names.get(view);
        if (event === TEMPLATE_UPDATE && name !== undefined) runs.count(name);
      });
      await action();
      stop();
      return runs.take();
    },
    change: (id: string, fields: Partial<Node>) =>
      update((all) => all.map((node) => (node.id === id ? { ...node, ...fields } : node))),
    text: (id: string) => element(`[data-id="${id}"]`).textContent.trim().replace(/\s+/g, ' '),
  };
}

describe('a component as a node type', () => {
  it('draws every node of its type and gets the inputs it declares', async () => {
    const { change, text, element } = await page(testNode('w', 7, 0, { type: 'wide' }), testNode('d', 0, 0));
    expect(text('w')).toBe('w wide false 7 true unset');
    expect(element('[data-id="w"]').className).toContain('angular-flow__node-wide');
    await change('w', { selected: true, position: { x: 9, y: 0 } });
    expect(text('w')).toBe('w wide true 9 true unset');
    expect(text('d')).toBe('d');
  });

  it('is told in development which of its inputs are never set', async () => {
    const { reported } = await page(
      testNode('w', 0, 0, { type: 'wide' }),
      testNode('v', 0, 0, { type: 'wide' }),
      testNode('t', 0, 0, { type: 'task' }),
    );
    expect(isDevMode()).toBe(true);
    expect(new Set(reported).size).toBe(1);
    expect(reported[0]).toMatch(/^unbound-input: The node component \w*Wide .* never set: other\./);
  });

  it('replaces a type of the kit, and the fallback with it', async () => {
    const { component, fixture, text, reported } = await page(
      testNode('d', 0, 0),
      testNode('u', 5, 0, { type: 'unknown' }),
    );
    component.types.set({ default: Wide });
    await fixture.whenStable();
    expect(text('d')).toBe('d default false 0 true unset');
    expect(text('u')).toContain('u unknown');
    // The service itself reports the same problem once.
    expect(new Set(reported.filter((line) => line.startsWith('003')))).toEqual(
      new Set(['003: Node type "unknown" not found. Using fallback type "default".']),
    );
  });
});

describe('a template as a node type', () => {
  it('draws every node of its type, next to components', async () => {
    const { change, text } = await page(
      testNode('n', 0, 0, { type: 'note' }),
      testNode('m', 0, 0, { type: 'note', selected: true }),
      testNode('t', 0, 0, { type: 'task' }),
    );
    expect(['n', 'm', 't'].map(text)).toEqual(['n n false', 'm m true', 't']);
    await change('n', { data: { label: 'new' } });
    expect(text('n')).toBe('new new false');
    await change('n', { type: 'task' });
    expect(text('n')).toBe('new');
  });

  it('gives everything inside it the context of the node', async () => {
    const { fixture } = await page(testNode('n', 3, 0, { type: 'note' }));
    const probe = fixture.debugElement.query(By.directive(Probe)).injector.get(Probe);
    expect([probe.node.id(), probe.node.positionAbsoluteX()]).toEqual(['n', 3]);
  });

  it('runs again only when something it reads has changed, in a component that does not read the nodes', async () => {
    const { change } = await page(testNode('n', 0, 0, { type: 'quiet' }), testNode('m', 0, 0, { type: 'quiet' }));
    await change('n', { position: { x: 5, y: 5 }, dragging: true });
    expect(renders.take()).toEqual({});
    await change('n', { data: { label: 'x' } });
    expect(renders.take()).toEqual({ n: 1 });
  });

  it('runs with the page that declares it, which is what Angular does with every template', async () => {
    const { change } = await page(testNode('n', 0, 0, { type: 'note' }), testNode('m', 0, 0, { type: 'note' }));
    await change('n', { position: { x: 5, y: 5 } });
    expect(renders.take()).toEqual({ n: 1, m: 1 });
  });

  it('wins over a component, and registers while it exists', async () => {
    const { component, fixture, text } = await page(testNode('n', 0, 0, { type: 'note' }));
    const registry = fixture.debugElement.query(By.directive(Wireloom)).injector.get(NodeTypeRegistry);
    component.types.set({ note: Wide });
    await fixture.whenStable();
    expect(text('n')).toBe('n n false');
    component.withTemplate.set(false);
    await fixture.whenStable();
    expect(text('n')).toBe('n note false 0 true unset');
    expect(registry.resolve('note')).toBe(Wide);
  });
});

/** A plugin that brings its node types. */
@Directive({ selector: '[appPlugin]', providers: [provideNodeTypes({ note: Wide, task: Wide })] })
class Plugin {}

@Component({
  imports: [Plugin, Wireloom],
  template: '<wire-loom appPlugin [(nodes)]="nodes" [nodeTypes]="types()" />',
  providers: [provideNodeTypes({ note: Task, other: Task })],
})
class WithPlugin extends Page {}

describe('node types that are provided', () => {
  it('are there for the first render, behind the input, the nearest first', async () => {
    const said = vi.spyOn(console, 'warn');
    const { component, element, fixture, host } = await render(WithPlugin);
    const of = (id: string) => element(`[data-id="${id}"]`).firstElementChild?.localName;
    component.nodes.set(['note', 'task', 'other'].map((type, i) => testNode(type, i * 200, 0, { type })));
    await fixture.whenStable();
    expect(['note', 'task', 'other'].map(of)).toEqual(['app-wide', 'app-task', 'app-task']);
    component.types.set({ other: Wide });
    await fixture.whenStable();
    expect(['note', 'task', 'other'].map(of)).toEqual(['app-wide', 'app-wide', 'app-wide']);
    expect(host.querySelectorAll('.angular-flow__node-default')).toHaveLength(0);
    expect(said.mock.calls.flat().filter((line) => String(line).includes('not found'))).toEqual([]);
  });
});

describe('the list of nodes', () => {
  it('makes one view for a new node, ends one for a removed node and keeps the others', async () => {
    const { component, update } = await page();
    expect(log.splice(0)).toEqual(['create a', 'create b', 'create c']);
    await update((nodes) => [...nodes, testNode('d', 0, 0, { type: 'task' })]);
    expect(log.splice(0)).toEqual(['create d']);
    expect(renders.take()).toEqual({ d: 1 });
    await update((nodes) => nodes.filter(({ id }) => id !== 'b'));
    expect(log.splice(0)).toEqual(['destroy b']);
    await update((nodes) => [...nodes].reverse());
    expect(log).toEqual([]);
    expect(renders.take()).toEqual({});
    expect(component.nodes().map(({ id }) => id)).toEqual(['d', 'c', 'a']);
  });

  it('ends as a whole, in order and before the new nodes come, when no node is left', async () => {
    const { host, update } = await page();
    log.splice(0);
    const elements = () => [...host.querySelectorAll('.angular-flow__node')];
    const before = elements();
    const removed: unknown[] = [];
    const remove = vi.spyOn(Element.prototype, 'remove').mockImplementation(function (this: Element) {
      removed.push(this);
      this.parentNode?.removeChild(this);
    });
    await update(() => ['x', 'y'].map((id) => testNode(id, 0, 0, { type: 'task' })));
    expect(log.splice(0)).toEqual(['destroy a', 'destroy b', 'destroy c', 'create x', 'create y']);
    // The browser needs several times as long from the end.
    expect(removed.filter((element) => before.includes(element as Element))).toEqual(before);
    remove.mockRestore();
    expect(elements().map((element) => element.getAttribute('data-id'))).toEqual(['x', 'y']);

    const [, y] = elements();
    await update((nodes) => [testNode('z', 0, 0, { type: 'task' }), ...nodes.slice(1)]);
    expect(elements()[1]).toBe(y);
    expect([log.splice(0).sort(), elements().length]).toEqual([['create z', 'destroy x'], 2]);
    await update(() => []);
    expect(elements()).toEqual([]);
    await update(() => [testNode('a', 0, 0, { type: 'task' })]);
    expect(elements()).toHaveLength(1);
  });

  it('does not run on a drag or a selection, nor does a node view that reads only the data', async () => {
    const { change, viewRuns } = await page();
    const runs = await viewRuns(async () => {
      for (const x of [10, 20, 30]) await change('a', { position: { x, y: 0 }, dragging: true });
      await change('a', { selected: true });
    });
    expect([runs, renders.take()]).toEqual([{}, {}]);
  });

  it.each<[string, Partial<Node>, object, object]>([
    ['its data', { data: { label: 'new' } }, {}, { b: 1 }],
    ['its type', { type: 'default' }, { b: 1 }, {}],
  ])('leaves a change of one node to that node: %s', async (_, fields, views, components) => {
    const { change, viewRuns } = await page();
    expect(await viewRuns(() => change('b', fields))).toEqual(views);
    expect(renders.take()).toEqual(components);
  });

  it('is the only view that runs for a new node, besides that of the node', async () => {
    const { update, viewRuns } = await page();
    const add = () => update((nodes) => [...nodes, testNode('d', 0, 0)]);
    expect(await viewRuns(add)).toEqual({ list: 1 });
  });
});

@Component({ selector: 'app-listener', template: '' })
class Listener {
  readonly heard = signal<readonly string[]>([]);
  constructor() {
    injectFlowEvent('nodeClick', ({ node }) => {
      this.heard.update((ids) => [...ids, node.id]);
    });
  }
}

@Component({
  imports: [Listener, Wireloom],
  template: '<wire-loom [nodes]="nodes" (nodeClick)="clicked.push($event.node.id)"><app-listener /></wire-loom>',
})
class EventPage {
  readonly nodes = [testNode('a', 0, 0)];
  readonly clicked: string[] = [];
  readonly listener = viewChild.required(Listener);
}

describe('extensions of <wire-loom>', () => {
  it('hear a click on a node like the output', async () => {
    const { component, fixture } = await render(EventPage);
    const pipeline = fixture.debugElement.query(By.directive(Wireloom)).injector.get(InputPipeline);
    const driver = new SampleDriver(pipeline, new FakeClock());
    driver.down({ x: 1, y: 1 }, targetOf({ kind: 'node', id: 'a' }));
    driver.up();
    expect([component.clicked, component.listener().heard()]).toEqual([['a'], ['a']]);
  });

  it('run a behaviour for each node and end it with the node', async () => {
    const seen: string[] = [];
    const behavior = provideNodeBehavior(() => {
      const node = injectNodeContext();
      const id = node.id();
      seen.push(`start ${id} ${String(node.data()['label'])}`);
      inject(DestroyRef).onDestroy(() => seen.push(`end ${id}`));
    });
    const { component, fixture } = await render(Page, [behavior]);
    expect(seen.splice(0)).toEqual(['start a a', 'start b b', 'start c c']);
    component.nodes.update((nodes) => nodes.slice(1));
    await fixture.whenStable();
    expect(seen).toEqual(['end a']);
  });
});
