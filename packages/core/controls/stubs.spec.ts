// What the stubs of WP-202 promise until it replaces them. WP-202 deletes this file.
import { Component } from '@angular/core';
import { render } from '../../primitives/src/lib/testing-internal';
import { ControlButton, Controls } from './public-api';

@Component({
  imports: [ControlButton, Controls],
  template: `<wl-controls showZoom="false" orientation="horizontal"
    ><wl-control-button command="x" ariaLabel="Do" disabled>x</wl-control-button></wl-controls
  >`,
})
class Page {}

describe('stubs of controls', () => {
  it('have their elements', async () => {
    const { element } = await render(Page);
    expect([...element('wl-controls').classList].sort()).toEqual([
      'angular-flow__controls',
      'angular-flow__panel',
      'bottom',
      'horizontal',
      'left',
    ]);
    const button = element('button');
    expect([button.className, button.getAttribute('aria-label'), button.hasAttribute('disabled')]).toEqual([
      'angular-flow__controls-button',
      'Do',
      true,
    ]);
  });
});
