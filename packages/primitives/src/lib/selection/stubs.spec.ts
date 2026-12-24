// What the stubs of WP-140 promise until it replaces them. WP-140 deletes this file.
import { Component, runInInjectionContext } from '@angular/core';
import { FlowEvents, NodesState, SelectionState } from '../contracts';
import { WlFlow } from '../flow';
import { FakeNodesState, createFlowInjector, expectNotImplemented, render, testNode } from '../testing-internal';
import { WlNodesSelection, WlSelectionBox, injectOnSelectionChange } from './index';

@Component({
  imports: [WlFlow, WlNodesSelection, WlSelectionBox],
  template: `
    <div wlFlow>
      <b wlSelectionBox #box="wlSelectionBox">{{ box.rect() === null }}</b>
      <i wlNodesSelection #nodes="wlNodesSelection">{{ nodes.active() }} {{ nodes.bounds() === null }}</i>
    </div>
  `,
})
class Page {}

describe('stubs of the selection', () => {
  it('reads the selection of the data and refuses writes', () => {
    const injector = createFlowInjector({ provide: NodesState, useClass: FakeNodesState });
    injector.get(NodesState).setNodes([testNode('a', 0, 0, { selected: true }), testNode('b', 0, 0)]);
    const selection = injector.get(SelectionState);
    expect([selection.nodeIds(), selection.edgeIds(), selection.rect(), selection.boxActive()]).toEqual([
      ['a'],
      [],
      null,
      false,
    ]);
    expectNotImplemented('WP-140', [
      () => {
        selection.select({ nodes: ['a'] });
      },
      () => {
        selection.deselect({ nodes: ['a'] });
      },
      () => {
        selection.replace({ nodes: ['a'] });
      },
      () => {
        selection.selectAll();
      },
      () => {
        selection.clear();
      },
      () => {
        selection.setRect(null);
      },
      () => {
        selection.setBoxActive(false);
      },
    ]);
  });

  it('shows no box and hears a change of the selection', async () => {
    const { element } = await render(Page);
    expect(element('.wl-selection-box').textContent).toBe('true');
    expect(element('.wl-nodes-selection').textContent).toBe('false true');
    const injector = createFlowInjector();
    const calls: number[] = [];
    runInInjectionContext(injector, () => {
      injectOnSelectionChange(({ nodes }) => calls.push(nodes.length));
    });
    injector.get(FlowEvents).emit('selectionChange', { nodes: [], edges: [] });
    expect(calls).toEqual([0]);
  });
});
