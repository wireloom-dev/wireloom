// What the stubs of WP-131 promise until it replaces them. WP-131 deletes this file.
import { Component, signal } from '@angular/core';
import { WlFlow } from '../flow';
import { render } from '../testing-internal';
import { WlReconnectAnchor } from './index';

@Component({
  imports: [WlFlow, WlReconnectAnchor],
  template: `
    <div wlFlow>
      <b wlReconnectAnchor type="source" dragThreshold="3" [(reconnecting)]="busy" #anchor="wlReconnectAnchor">{{
        anchor.dragThreshold()
      }}</b>
    </div>
  `,
})
class Page {
  readonly busy = signal(false);
}

describe('wlReconnectAnchor', () => {
  it('has its inputs', async () => {
    expect((await render(Page)).element('.wl-reconnect-anchor').textContent).toBe('3');
  });
});
