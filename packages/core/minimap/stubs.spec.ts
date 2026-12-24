// What the stubs of WP-203 promise until it replaces them. WP-203 deletes this file.
import { Component } from '@angular/core';
import { render } from '../../primitives/src/lib/testing-internal';
import { MiniMap, MiniMapNodeTemplate } from './public-api';

@Component({
  imports: [MiniMap, MiniMapNodeTemplate],
  template: `<wl-minimap pannable zoomable
    ><ng-template wlMiniMapNode let-node let-x="x">{{ node.id }}{{ x.toFixed() }}</ng-template></wl-minimap
  >`,
})
class Page {}

describe('stubs of minimap', () => {
  it('have their elements', async () => {
    const { element } = await render(Page);
    expect([...element('wl-minimap').classList].sort()).toEqual([
      'angular-flow__minimap',
      'angular-flow__panel',
      'bottom',
      'right',
    ]);
  });
});
