// What the stubs of WP-206 promise until it replaces them. WP-206 deletes this file.
import { Component } from '@angular/core';
import { render } from '../../primitives/src/lib/testing-internal';
import { EdgeToolbar } from './public-api';

@Component({
  imports: [EdgeToolbar],
  template: `<wl-edge-toolbar x="1" y="2" alignX="left">x</wl-edge-toolbar>`,
})
class Page {}

describe('stubs of edge-toolbar', () => {
  it('have their elements', async () => {
    const { element } = await render(Page);
    expect([...element('wl-edge-toolbar').classList].sort()).toEqual([]);
    expect(element('wl-edge-toolbar').textContent).toBe('');
  });
});
