// What the stubs of WP-103 promise until it replaces them. WP-103 deletes this file.
import { Component } from '@angular/core';
import { WlFlow } from '../flow';
import { render } from '../testing-internal';
import { WlViewport } from './index';

@Component({
  imports: [WlFlow, WlViewport],
  template: '<div wlFlow><div wlViewport #layer="wlViewport">{{ layer.viewport().zoom }}</div></div>',
})
class Page {}

describe('wlViewport', () => {
  it('knows the viewport of its flow', async () => {
    const { element } = await render(Page);
    expect(element('.wl-viewport').textContent).toBe('1');
  });
});
