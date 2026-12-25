import { Component, inject, runInInjectionContext, signal, viewChild } from '@angular/core';
import type { Node } from '@wireloom/kernel';
import { FlowOptions, NodesState } from '../contracts';
import { WlFlow } from '../flow';
import { RenderCounter, createFlowInjector, gridNodes, render, testNode } from '../testing-internal';
import { NODE_CONTEXT, NODE_ID } from '../tokens';
import { WlNodeView, injectNodeContext, injectNodeId } from './index';
import { ShownNodes, change } from './shown-nodes.test-d';

const renders = new RenderCounter();

@Component({
  selector: 'app-title',
  template: '{{ renders.count("title") }}{{ id() }}: {{ node.data()["label"] }}',
})
class Title {
  protected readonly renders = renders;
  readonly id = injectNodeId();
  readonly node = injectNodeContext();
}

@Component({
  imports: [ShownNodes, Title, WlFlow, WlNodeView],
  template: `
    <div wlFlow [nodesConnectable]="connectable()" [(appNodes)]="nodes">
      @if (shown()) {
        <div wlNodeView id="a" #a="wlNodeView"><app-title /></div>
      }
    </div>
  `,
})
class Page {
  readonly nodes = signal<readonly Node[]>([
    testNode('p', 100, 100, { type: 'group' }),
    testNode('a', 10, 20, { parentId: 'p', sourcePosition: 'right' }),
  ]);
  readonly connectable = signal(true);
  readonly shown = signal(true);
  readonly title = viewChild.required(Title);
  readonly directive = viewChild.required<WlNodeView>('a');
}

@Component({ selector: 'app-one-of-many', template: '{{ count() }}{{ node.data()["label"] }}' })
class OneOfMany {
  protected readonly node = injectNodeContext();
  protected readonly count = () => renders.count(this.node.id());
}

@Component({
  imports: [OneOfMany, ShownNodes, WlFlow, WlNodeView],
  template: `
    <div wlFlow [(appNodes)]="nodes">
      @for (id of ids; track id) {
        <div wlNodeView [id]="id"><app-one-of-many /></div>
      }
    </div>
  `,
})
class LargePage {
  readonly nodes = signal<readonly Node[]>(gridNodes(10_000));
  protected readonly ids = this.nodes().map(({ id }) => id);
  readonly state = viewChild.required(WlFlow, { read: NodesState });
}

/** Every property of the context with its value. */
const valuesOf = ({ node }: Title) => ({
  id: node.id(),
  type: node.type(),
  data: node.data(),
  selected: node.selected(),
  dragging: node.dragging(),
  draggable: node.draggable(),
  selectable: node.selectable(),
  isConnectable: node.isConnectable(),
  deletable: node.deletable(),
  position: [node.positionAbsoluteX(), node.positionAbsoluteY()],
  size: [node.width(), node.height()],
  zIndex: node.zIndex(),
  parentId: node.parentId(),
  sides: [node.sourcePosition(), node.targetPosition()],
  dragHandle: node.dragHandle(),
});

describe('injectNodeContext', () => {
  it('has one signal per property, and the id', async () => {
    const { component } = await render(Page);
    expect(valuesOf(component.title())).toEqual({
      id: 'a',
      type: 'default',
      data: { label: 'a' },
      selected: false,
      dragging: false,
      draggable: true,
      selectable: true,
      isConnectable: true,
      deletable: true,
      position: [110, 120],
      size: [100, 40],
      zIndex: 1,
      parentId: 'p',
      sides: ['right', undefined],
      dragHandle: undefined,
    });
    expect(component.title().id()).toBe('a');
    expect(component.title().node).toBe(component.directive().context);
    expect(component.title().node.data).toBe(component.directive().context.data);
  });

  it('asks the node first and the options of the flow second', async () => {
    const { component, fixture } = await render(Page);
    component.connectable.set(false);
    component.nodes.update(change('a', { draggable: false, selectable: false, deletable: false, type: 'task' }));
    await fixture.whenStable();
    expect(valuesOf(component.title())).toMatchObject({
      type: 'task',
      draggable: false,
      selectable: false,
      isConnectable: false,
      deletable: false,
    });
    component.nodes.update(change('a', { connectable: true }));
    await fixture.whenStable();
    expect(component.title().node.isConnectable()).toBe(true);
  });

  it('runs a view that reads only the data when the data changes, not on a drag or a selection', async () => {
    const { component, fixture, element } = await render(Page);
    renders.take();
    component.nodes.update(change('a', { position: { x: 50, y: 50 }, dragging: true }));
    await fixture.whenStable();
    component.nodes.update(change('a', { selected: true }));
    await fixture.whenStable();
    expect(component.title().node.positionAbsoluteX()).toBe(150);
    expect(renders.take()).toEqual({});

    component.nodes.update(change('a', { data: { label: 'new' } }));
    await fixture.whenStable();
    expect(renders.take()).toEqual({ title: 1 });
    expect(element('app-title').textContent).toBe('a: new');
  });

  it('runs one view of ten thousand for new data, from the array and from the flow', { timeout: 60_000 }, async () => {
    const { component, fixture } = await render(LargePage);
    expect(Object.keys(renders.take())).toHaveLength(10_000);
    component.nodes.update(change('n55', { data: { label: 'new' } }));
    await fixture.whenStable();
    expect(renders.take()).toEqual({ n55: 1 });
    component.state().updateNodeData('n77', { label: 'newer' });
    await fixture.whenStable();
    expect(renders.take()).toEqual({ n77: 1 });
    expect(component.nodes()[77]?.data).toEqual({ label: 'newer' });
  });

  it('keeps the last values of a node that is gone', async () => {
    const { component } = await render(Page);
    const { node } = component.title();
    expect(node.data()).toEqual({ label: 'a' });
    component.nodes.set([]);
    expect(node.data()).toEqual({ label: 'a' });
  });

  it.each([
    ['injectNodeId', injectNodeId],
    ['injectNodeContext', injectNodeContext],
  ])('%s says what is missing outside a node, and in a flow that a node contains', (name, injectIt) => {
    const outside = createFlowInjector();
    const nested = createFlowInjector({ provide: NODE_ID, useValue: null }, { provide: NODE_CONTEXT, useValue: null });
    for (const injector of [outside, nested]) {
      expect(() => runInInjectionContext(injector, () => injectIt())).toThrow(`${name}() needs a node around it`);
      expect(runInInjectionContext(injector, () => inject(FlowOptions))).toBeDefined();
    }
  });
});
