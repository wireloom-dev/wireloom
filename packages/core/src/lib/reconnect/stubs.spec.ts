// What the stubs of WP-131 promise until it replaces them. WP-131 deletes this file.
import { Component, signal } from '@angular/core';
import { render } from '../../../../primitives/src/lib/testing-internal';
import { EdgeReconnectAnchor } from './index';

@Component({
  imports: [EdgeReconnectAnchor],
  template: `
    <wl-edge-reconnect-anchor type="source" size="30" dragThreshold="2" [(reconnecting)]="busy" #anchor />
    {{ anchor.size() }} {{ anchor.dragThreshold() }}
  `,
})
class Page {
  readonly busy = signal(false);
}

describe('<wl-edge-reconnect-anchor>', () => {
  it('has its inputs', async () => {
    expect((await render(Page)).host.textContent.trim()).toBe('30 2');
  });
});
