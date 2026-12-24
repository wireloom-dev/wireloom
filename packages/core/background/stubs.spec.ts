// What the stubs of WP-201 promise until it replaces them. WP-201 deletes this file.
import { Component } from '@angular/core';
import { render } from '../../primitives/src/lib/testing-internal';
import { Background } from './public-api';

@Component({
  imports: [Background],
  template: `<wl-background variant="lines" [gap]="10" [offset]="[1, 2]" />`,
})
class Page {}

describe('stubs of background', () => {
  it('have their elements', async () => {
    const { element } = await render(Page);
    expect([...element('wl-background').classList].sort()).toEqual([
      'angular-flow__background',
      'angular-flow__container',
    ]);
  });
});
