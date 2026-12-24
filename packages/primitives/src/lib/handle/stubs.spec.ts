// What the stubs of WP-125 promise until it replaces them. WP-125 deletes this file.
import { Component } from '@angular/core';
import { HandleRegistry } from '../contracts';
import { WlFlow } from '../flow';
import { createFlowInjector, render } from '../testing-internal';
import type { HandleDescriptor } from '../types';
import { WlHandle } from './index';

@Component({
  imports: [WlFlow, WlHandle],
  template: `<div wlFlow>
    <b wlHandle id="a" connectableEnd="false" #handle="wlHandle">{{
      [
        handle.type(),
        handle.position(),
        handle.id(),
        handle.connectable(),
        handle.connectableEnd(),
        handle.connection().valid,
      ].join(' ')
    }}</b>
  </div>`,
})
class Page {}

describe('stubs of the handles', () => {
  it('has the defaults of upstream', async () => {
    const { element } = await render(Page);
    expect(element('.wl-handle').textContent).toBe('source top a true false false');
  });

  it('knows no handle', () => {
    const registry = createFlowInjector().get(HandleRegistry);
    registry.register({} as HandleDescriptor)();
    expect(registry.handle({ nodeId: 'a', handleId: null, type: 'source' })).toBeUndefined();
    expect(registry.handlesOf('a')).toEqual([]);
  });
});
