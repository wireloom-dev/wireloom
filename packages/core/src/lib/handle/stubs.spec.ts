// What the stubs of WP-125 promise until it replaces them. WP-125 deletes this file.
import { Component } from '@angular/core';
import { WlFlow } from '@wireloom/primitives';
import { render } from '../../../../primitives/src/lib/testing-internal';
import { Handle } from './index';

@Component({
  imports: [Handle, WlFlow],
  template: '<div wlFlow><wl-handle type="source" position="right" id="a" (connect)="heard()">x</wl-handle></div>',
})
class Page {
  heard(): void {
    return;
  }
}

describe('<wl-handle>', () => {
  it('is a wlHandle with its content', async () => {
    const handle = (await render(Page)).element('wl-handle');
    expect([handle.className, handle.textContent]).toEqual(['wl-handle angular-flow__handle', 'x']);
  });
});
