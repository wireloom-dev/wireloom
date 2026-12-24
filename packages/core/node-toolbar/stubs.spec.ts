// What the stubs of WP-205 promise until it replaces them. WP-205 deletes this file.
import { Component } from '@angular/core';
import { render } from '../../primitives/src/lib/testing-internal';
import { NodeToolbar } from './public-api';

@Component({
  imports: [NodeToolbar],
  template: `<wl-node-toolbar nodeId="a" position="right">x</wl-node-toolbar>`,
})
class Page {}

describe('stubs of node-toolbar', () => {
  it('have their elements', async () => {
    const { element } = await render(Page);
    expect([...element('wl-node-toolbar').classList].sort()).toEqual([]);
    expect(element('wl-node-toolbar').textContent).toBe('');
  });
});
