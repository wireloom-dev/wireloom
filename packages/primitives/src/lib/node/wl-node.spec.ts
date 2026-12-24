import { Component, DestroyRef, Injector, inject, signal, viewChild } from '@angular/core';
import type { Node, XYPosition } from '@wireloom/kernel';
import { provideNodeBehavior } from '../config';
import { DirectiveSources, ElementRegistry, FlowMeasurer } from '../contracts';
import { WlFlow } from '../flow';
import { fake, provideFake, render, renderOnServer, testNode } from '../testing-internal';
import { FLOW_OVERRIDES } from '../tokens';
import type { NodeDirectiveInputs } from '../types';
import { WlNode, WlNodeView, injectNodeContext, injectNodeId } from './index';
import { ShownNodes, change } from './shown-nodes.test-d';

@Component({ selector: 'app-inside', template: '{{ id() }}' })
class Inside {
  readonly id = injectNodeId();
}

@Component({
  imports: [Inside, WlFlow, WlNode],
  template: `
    <div wlFlow>
      <div
        wlNode
        id="a"
        [(position)]="position"
        [(selected)]="selected"
        [(width)]="width"
        draggable="false"
        type="task"
      >
        <app-inside />
      </div>
    </div>
  `,
})
class DeclaredPage {
  readonly position = signal<XYPosition>({ x: 1, y: 2 });
  readonly selected = signal(false);
  readonly width = signal(80);
}

@Component({
  selector: 'app-root',
  imports: [ShownNodes, WlFlow, WlNodeView],
  template: `
    <div wlFlow nodesDraggable="false" [(appNodes)]="nodes">
      @for (id of ids(); track id) {
        <section wlNodeView class="own" style="color: green" [id]="id" #n="wlNodeView">{{ n.context.width() }}</section>
      }
    </div>
  `,
})
class Page {
  readonly ids = signal<readonly string[]>(['a']);
  readonly nodes = signal<readonly Node[]>([{ id: 'a', position: { x: 10, y: 20 }, data: {} }]);
  readonly flow = viewChild.required(ShownNodes);
  readonly flowInjector = viewChild.required(WlFlow, { read: Injector });
}

/** A page whose measurer writes down what it is asked. */
async function measuredPage() {
  const asked: string[] = [];
  const measurer = provideFake(FlowMeasurer, {
    observeContainer: () => () => undefined,
    observeNode: (id, element) => {
      asked.push(`observe ${id} ${element.localName}`);
      return () => asked.push(`forget ${id}`);
    },
    request: (ids) => asked.push(`request ${String(ids)}`),
  });
  const rendered = await render(Page, [{ provide: FLOW_OVERRIDES, useValue: [measurer] }]);
  return { ...rendered, asked, take: () => asked.splice(0) };
}

describe('a node of the flow and a node of the template', () => {
  @Component({ selector: 'app-around', template: '{{ view.id() }} {{ id() }} {{ context.selected() }}' })
  class Around {
    readonly view = inject(WlNodeView);
    readonly id = injectNodeId();
    readonly context = injectNodeContext();
  }

  @Component({
    imports: [Around, ShownNodes, WlFlow, WlNode, WlNodeView],
    template: `
      <div wlFlow [(appNodes)]="nodes" (flowError)="errors.push($event.code)">
        @for (id of ids(); track id) {
          <section wlNodeView [id]="id"><app-around /></section>
        }
        <article wlNode id="own" [selected]="true"><app-around /></article>
      </div>
    `,
  })
  class Both {
    readonly nodes = signal<readonly Node[]>([testNode('a', 1, 2)]);
    readonly ids = signal(['a']);
    readonly errors: string[] = [];
    readonly flow = viewChild.required(ShownNodes);
  }

  it('are both in the flow once: the view defines nothing', async () => {
    const { component, element } = await render(Both);
    expect(component.flow().state.ids()).toEqual(['a', 'own']);
    expect(component.flow().state.node('a')).toBe(component.nodes()[0]);
    expect(component.nodes()).toHaveLength(1);
    expect(component.errors).toEqual([]);
    expect(element('section').classList).toContain('wl-node');
    expect(element('article').classList).toContain('wl-node');
  });

  it('give the same to what is inside', async () => {
    const { element } = await render(Both);
    expect(element('section').textContent).toBe('a a false');
    expect(element('article').textContent).toBe('own own true');
  });

  it('end quietly: a view whose node is gone defines none, before and after it goes itself', async () => {
    const { component, fixture, host } = await render(Both);
    component.nodes.set([]);
    await fixture.whenStable();
    expect(component.flow().state.ids()).toEqual(['own']);
    component.ids.set([]);
    await fixture.whenStable();
    expect(host.querySelector('section')).toBeNull();
    expect(component.flow().state.ids()).toEqual(['own']);
    expect(component.errors).toEqual([]);
  });
});

describe('wlNodeView', () => {
  it('defines a node from its inputs and writes back through its models', async () => {
    const defined: NodeDirectiveInputs[] = [];
    const sources = fake(DirectiveSources, { defineNode: (node: NodeDirectiveInputs) => defined.push(node) });
    const { component, element } = await render(DeclaredPage, [
      { provide: FLOW_OVERRIDES, useValue: [{ provide: DirectiveSources, useValue: sources }] },
    ]);
    const [node] = defined;
    expect(element('app-inside').textContent).toBe('a');
    expect([node?.id(), node?.position(), node?.draggable(), node?.width(), node?.type(), node?.height()]).toEqual([
      'a',
      { x: 1, y: 2 },
      false,
      80,
      'task',
      undefined,
    ]);
    node?.position.set({ x: 5, y: 5 });
    node?.selected.set(true);
    node?.widthChange.emit(120);
    expect([component.position(), component.selected(), component.width()]).toEqual([{ x: 5, y: 5 }, true, 120]);
  });

  it('places its element and hides it until the size of the node is known', async () => {
    const { component, element, fixture } = await measuredPage();
    const { style } = element('section');
    expect([style.transform, style.zIndex, style.visibility]).toEqual(['translate(10px, 20px)', '0', 'hidden']);
    expect(style.color).toBe('green');

    component.nodes.update(change('a', { width: 100, height: 40, zIndex: 5 }));
    await fixture.whenStable();
    expect([style.zIndex, style.visibility, style.width, style.height]).toEqual(['5', '', '100px', '40px']);
    expect(element('section').textContent).toBe('100');

    component.nodes.update(change('a', { position: { x: -1.5, y: -2 } }));
    await fixture.whenStable();
    expect(style.transform).toBe('translate(-1.5px, -2px)');
  });

  it('lets the style of the node win over the place and the size of the node over its style', async () => {
    const { component, element, fixture } = await measuredPage();
    const { style } = element('section');
    component.nodes.update(
      change('a', { width: 100, height: 40, style: { zIndex: 9, width: 7, color: 'red !important' } }),
    );
    await fixture.whenStable();
    expect([style.zIndex, style.width, style.color]).toEqual(['9', '100px', 'red']);
    expect(style.getPropertyPriority('color')).toBe('important');

    component.nodes.update(change('a', { style: 'opacity: 0.5' }));
    await fixture.whenStable();
    expect([style.zIndex, style.width, style.color, style.opacity]).toEqual(['0', '100px', '', '0.5']);
    component.nodes.update(change('a', { hidden: true }));
    await fixture.whenStable();
    expect(style.display).toBe('none');
  });

  it('uses the initial size until the node is measured', async () => {
    const { component, element, fixture } = await measuredPage();
    const { style } = element('section');
    component.nodes.update(change('a', { initialWidth: 80, initialHeight: 30 }));
    await fixture.whenStable();
    expect([style.width, style.height, style.visibility]).toEqual(['80px', '30px', '']);
    component.nodes.update(change('a', { measured: { width: 90, height: 35 } }));
    await fixture.whenStable();
    expect([style.width, style.height, style.visibility]).toEqual(['', '', '']);
  });

  it('has a class per state, and none of the kit', async () => {
    const { component, element, fixture } = await measuredPage();
    const classes = () => element('section').className.split(' ');
    expect(classes()).toEqual(['wl-node', 'own', 'selectable', 'connectable']);
    component.nodes.update((nodes) => [
      ...change('a', { selected: true, dragging: true, draggable: true, selectable: false, connectable: false })(nodes),
      testNode('child', 0, 0, { parentId: 'a' }),
    ]);
    await fixture.whenStable();
    expect(classes()).toEqual(['wl-node', 'own', 'selected', 'dragging', 'draggable', 'parent']);
  });

  it('writes its classes with one call, and nothing when they are the same', async () => {
    const add = vi.spyOn(DOMTokenList.prototype, 'add');
    const { component, element, fixture } = await render(Page);
    const { classList } = element('section');
    const calls = () => add.mock.contexts.filter((list) => list === classList).length;
    expect([...classList]).toEqual(expect.arrayContaining(['selectable', 'connectable']));
    expect(calls()).toBe(1);
    component.nodes.set([{ id: 'a', position: { x: 11, y: 20 }, data: {} }]);
    await fixture.whenStable();
    expect(calls()).toBe(1);
  });

  it('registers its element for input and measurement, and takes both back', async () => {
    const { component, element, fixture, take } = await measuredPage();
    const registry = component.flowInjector().get(ElementRegistry);
    const section = element('section');
    const root = element('[wlFlow]');
    const noPan = () => registry.resolve([section, root], root).noPan;
    expect(take()).toEqual(['observe a section']);
    expect(registry.elementOf('node', 'a')).toBe(section);
    expect(registry.resolve([section, root], root).part).toEqual({ kind: 'node', id: 'a' });
    expect(noPan()).toBe(false);
    component.nodes.update(change('a', { draggable: true }));
    await fixture.whenStable();
    expect(noPan()).toBe(true);

    component.ids.set([]);
    await fixture.whenStable();
    expect(take()).toEqual(['forget a']);
    expect(registry.elementOf('node', 'a')).toBeNull();
  });

  it('is measured again when its type or the side of its handles changes, and not when it moves', async () => {
    const { component, fixture, take } = await measuredPage();
    take();
    for (const fields of [{ type: 'task' }, { sourcePosition: 'left' }, { targetPosition: 'right' }] as const) {
      component.nodes.update(change('a', fields));
      await fixture.whenStable();
      expect(take()).toEqual(['request a']);
    }
    component.nodes.update(change('a', { position: { x: 1, y: 1 }, selected: true, data: { label: 'b' } }));
    await fixture.whenStable();
    component.nodes.update(change('a', { measured: { width: 90, height: 35 } }));
    await fixture.whenStable();
    expect(take()).toEqual([]);
  });

  it('is measured again when its node is replaced under the same id', async () => {
    const { component, fixture, take } = await measuredPage();
    const { state } = component.flow();
    component.nodes.update(change('a', { measured: { width: 90, height: 35 } }));
    await fixture.whenStable();
    expect(state.measured('a')).toBeDefined();
    take();
    component.nodes.set([{ id: 'a', position: { x: 0, y: 0 }, data: {} }]);
    await fixture.whenStable();
    expect(state.measured('a')).toBeUndefined();
    expect(take()).toEqual(['request a']);
  });

  it('is in the HTML of the server at its place, and visible when it has a size', async () => {
    const html = await renderOnServer(ServerPage);
    const [sized = '', unsized = ''] = html.match(/<section[^>]*>/g) ?? [];
    expect(sized).toContain('translate(10px');
    expect(sized).toMatch(/width:\s*100px/);
    expect(sized).toMatch(/background-color:\s*red/);
    expect(sized).toMatch(/class="[^"]*selected/);
    expect(sized).not.toContain('hidden');
    expect(unsized).toContain('translate(30px');
    expect(unsized).toMatch(/visibility:\s*hidden/);
  });
});

@Component({
  selector: 'app-server',
  imports: [ShownNodes, WlFlow, WlNodeView],
  template: `
    <div wlFlow [(appNodes)]="nodes">
      <section wlNodeView id="sized"></section>
      <section wlNodeView id="unsized"></section>
    </div>
  `,
})
class ServerPage {
  readonly nodes = signal<readonly Node[]>([
    testNode('sized', 10, 10, { selected: true, style: { backgroundColor: 'red' } }),
    { id: 'unsized', position: { x: 30, y: 30 }, data: {} },
  ]);
}

describe('provideNodeBehavior', () => {
  it('runs in the injection context of each node and ends with it', async () => {
    const log: string[] = [];
    const behavior = provideNodeBehavior(() => {
      const node = injectNodeContext();
      const id = injectNodeId()();
      log.push(`start ${id} ${inject(WlNodeView).id()} ${String(node.positionAbsoluteX())}`);
      inject(DestroyRef).onDestroy(() => log.push(`end ${id}`));
    });
    const { component, fixture } = await render(Page, [behavior]);
    expect(log.splice(0)).toEqual(['start a a 10']);
    component.nodes.update((nodes) => [...nodes, testNode('b', 7, 0)]);
    component.ids.set(['a', 'b']);
    await fixture.whenStable();
    expect(log.splice(0)).toEqual(['start b b 7']);
    component.ids.set(['b']);
    await fixture.whenStable();
    expect(log.splice(0)).toEqual(['end a']);
  });
});
