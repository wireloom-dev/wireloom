// What the stubs of WP-110 promise until it replaces them. WP-110 deletes this file.
import { Component, signal } from '@angular/core';
import { WlFlow } from '@wireloom/primitives';
import { render } from '../../../../primitives/src/lib/testing-internal';
import { NodeTypeRegistry } from '../types/type-registry';
import { NodeWrapper } from './node-wrapper';
import { WlNodeType } from './index';

@Component({
  imports: [NodeWrapper, WlFlow, WlNodeType],
  providers: [NodeTypeRegistry],
  template: `
    <div wlFlow><div wlKitNode id="a"></div></div>
    @if (shown()) {
      <ng-template [wlNodeType]="name()" />
    }
  `,
})
class Page {
  readonly name = signal('task');
  readonly shown = signal(true);
}

describe('stubs of the nodes', () => {
  it('has the element of a node', async () => {
    expect((await render(Page)).element('[wlKitNode]').className).toBe('wl-node angular-flow__node');
  });

  it('registers the template of a type while it exists', async () => {
    const { component, fixture } = await render(Page);
    const registry = fixture.debugElement.injector.get(NodeTypeRegistry);
    expect(registry.resolve('task')).toBeDefined();
    component.name.set('note');
    await fixture.whenStable();
    expect([registry.resolve('task') === undefined, registry.resolve('note') === undefined]).toEqual([true, false]);
    component.shown.set(false);
    await fixture.whenStable();
    expect(registry.resolve('note')).toBeUndefined();
  });
});
