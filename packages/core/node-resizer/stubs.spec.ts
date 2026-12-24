// What the stubs of WP-204 promise until it replaces them. WP-204 deletes this file.
import { Component } from '@angular/core';
import { render } from '../../primitives/src/lib/testing-internal';
import { NodeResizeControl, NodeResizer } from './public-api';

@Component({
  imports: [NodeResizeControl, NodeResizer],
  template: `<wl-node-resizer minWidth="100" /><wl-node-resize-control variant="line" position="left" minWidth="5" />`,
})
class Page {}

describe('stubs of node-resizer', () => {
  it('have their elements', async () => {
    const { element } = await render(Page);
    expect([...element('wl-node-resize-control').classList].sort()).toEqual([
      'angular-flow__resize-control',
      'line',
      'wl-resize-control',
    ]);
  });
});
