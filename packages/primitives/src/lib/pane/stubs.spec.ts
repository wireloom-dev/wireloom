// What the stubs of WP-140 promise until it replaces them. WP-140 deletes this file.
import { Component } from '@angular/core';
import { WlFlow } from '../flow';
import { render } from '../testing-internal';
import { WlPane } from './index';

@Component({ imports: [WlFlow, WlPane], template: '<div wlFlow><b wlPane></b></div>' })
class Page {}

describe('wlPane', () => {
  it('has its class', async () => {
    expect((await render(Page)).element('b').className).toBe('wl-pane');
  });
});
