// What the stubs of WP-111 promise until it replaces them. WP-111 deletes this file.
import { Component } from '@angular/core';
import { WlFlow } from '../flow';
import { render } from '../testing-internal';
import { WlDragHandle } from './index';

@Component({ imports: [WlDragHandle, WlFlow], template: '<div wlFlow><b wlDragHandle></b></div>' })
class Page {}

describe('wlDragHandle', () => {
  it('has its class', async () => {
    expect((await render(Page)).element('b').className).toBe('wl-drag-handle');
  });
});
