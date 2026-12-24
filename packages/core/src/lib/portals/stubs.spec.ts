// What the stubs of WP-121 promise until it replaces them. WP-121 deletes this file.
import { Component } from '@angular/core';
import { WlFlow } from '@wireloom/primitives';
import { render } from '../../../../primitives/src/lib/testing-internal';
import { EdgeLabel, EdgeLabelRenderer, ViewportPortal } from './index';

@Component({
  imports: [EdgeLabel, EdgeLabelRenderer, ViewportPortal, WlFlow],
  template: `
    <div wlFlow>
      <wl-edge-label-renderer>one</wl-edge-label-renderer>
      <wl-edge-label x="1" y="2" transparent>two</wl-edge-label>
      <wl-viewport-portal target="back">three</wl-viewport-portal>
      <wl-viewport-portal>four</wl-viewport-portal>
    </div>
  `,
})
class Page {}

describe('stubs of the portals', () => {
  it('renders nothing in place', async () => {
    expect((await render(Page)).host.textContent.trim()).toBe('');
  });
});
