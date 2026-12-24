// What the stubs of WP-110 promise until it replaces them. WP-110 deletes this file.
import { Component, runInInjectionContext, signal } from '@angular/core';
import type { XYPosition } from '@wireloom/kernel';
import { DirectiveSources } from '../contracts';
import { WlFlow } from '../flow';
import { createFlowInjector, expectNotImplemented, fake, render } from '../testing-internal';
import { FLOW_OVERRIDES, NODE_CONTEXT, NODE_ID } from '../tokens';
import type { NodeContext, NodeDirectiveInputs } from '../types';
import { createNodeContext } from './node-context';
import { WlNode, injectNodeContext, injectNodeId } from './index';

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
class Page {
  readonly position = signal<XYPosition>({ x: 1, y: 2 });
  readonly selected = signal(false);
  readonly width = signal(80);
}

describe('wlNode', () => {
  it('defines a node from its inputs and writes back through its models', async () => {
    const defined: NodeDirectiveInputs[] = [];
    const sources = fake(DirectiveSources, { defineNode: (node: NodeDirectiveInputs) => defined.push(node) });
    const { component, element } = await render(Page, [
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

  it('has no context yet', () => {
    const context = {} as NodeContext;
    const injector = createFlowInjector(
      { provide: NODE_ID, useValue: signal('a') },
      { provide: NODE_CONTEXT, useValue: context },
    );
    expect(runInInjectionContext(injector, () => injectNodeContext())).toBe(context);
    expectNotImplemented('WP-110', [() => createNodeContext(signal('a'))]);
  });
});
