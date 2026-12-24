// What the stubs of WP-204 promise until it replaces them. WP-204 deletes this file.
import { Component } from '@angular/core';
import { WlFlow } from '../flow';
import { render } from '../testing-internal';
import { WlResizeControl } from './index';

@Component({
  imports: [WlFlow, WlResizeControl],
  template: `<div wlFlow>
    <b wlResizeControl minWidth="20" keepAspectRatio #control="wlResizeControl">{{
      [control.position(), control.minWidth(), control.maxWidth() > 1e6, control.keepAspectRatio()].join(' ')
    }}</b>
  </div>`,
})
class Page {}

describe('wlResizeControl', () => {
  it('has the defaults of upstream', async () => {
    expect((await render(Page)).element('.wl-resize-control').textContent).toBe('bottom-right 20 true true');
  });
});
