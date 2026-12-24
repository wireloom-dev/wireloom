// What the stubs of WP-180 promise until it replaces them. WP-180 deletes this file.
import { Component, signal } from '@angular/core';
import type { PanelPosition } from '@wireloom/kernel';
import { render } from '../../../../primitives/src/lib/testing-internal';
import { Panel } from './index';

@Component({ imports: [Panel], template: '<wl-panel class="mine" [position]="position()">x</wl-panel>' })
class Page {
  readonly position = signal<PanelPosition>('top-left');
}

describe('<wl-panel>', () => {
  it('has a class for each side', async () => {
    const { component, element, fixture } = await render(Page);
    const classes = () => [...element('wl-panel').classList].sort();
    expect(classes()).toEqual(['angular-flow__panel', 'left', 'mine', 'top']);
    component.position.set('bottom-center');
    await fixture.whenStable();
    expect(classes()).toEqual(['angular-flow__panel', 'bottom', 'center', 'mine']);
  });
});
