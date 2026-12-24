// What the stubs of WP-130 promise until it replaces them. WP-130 deletes this file.
import { Component, TemplateRef, signal } from '@angular/core';
import { WlFlow } from '@wireloom/primitives';
import { render } from '../../../../primitives/src/lib/testing-internal';
import { ConnectionLineRegistry } from '../types/connection-line-registry';
import { ConnectionLine } from './connection-line';
import { ConnectionLineTemplate } from './index';

@Component({ imports: [ConnectionLine, WlFlow], template: '<div wlFlow><svg wlKitConnectionLine></svg></div>' })
class Line {}

@Component({
  imports: [ConnectionLineTemplate],
  providers: [ConnectionLineRegistry],
  template: `
    @if (shown()) {
      <ng-template wlConnectionLine />
    }
  `,
})
class Page {
  readonly shown = signal(true);
}

describe('the line', () => {
  it('has the element of the headless line', async () => {
    expect((await render(Line)).element('svg').getAttribute('class')).toContain('angular-flow__connectionline');
  });
});

describe('ng-template[wlConnectionLine]', () => {
  it('is registered while it exists', async () => {
    const { component, fixture } = await render(Page);
    const registry = fixture.debugElement.injector.get(ConnectionLineRegistry);
    const template = registry.view();
    expect(template).toBeInstanceOf(TemplateRef);
    expect(ConnectionLineTemplate.ngTemplateContextGuard(null as never, {})).toBe(true);
    component.shown.set(false);
    await fixture.whenStable();
    expect(registry.view()).toBeUndefined();
  });
});
