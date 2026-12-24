// What the stubs of WP-121 promise until it replaces them. WP-121 deletes this file.
import { Component, Injector, TemplateRef, viewChild } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { PortalRegistry } from '../contracts';
import { WlFlow } from '../flow';
import { createFlowInjector, render } from '../testing-internal';
import { WlPortal, WlPortalOutlet } from './index';

@Component({
  imports: [WlFlow, WlPortal, WlPortalOutlet],
  template: `
    <div wlFlow>
      <div wlPortalOutlet="root"></div>
      <ng-container *wlPortal="'root'">text</ng-container>
      <ng-template #template></ng-template>
    </div>
  `,
})
class Page {
  readonly template = viewChild.required<TemplateRef<unknown>>('template');
}

describe('stubs of the portals', () => {
  it('renders nothing', async () => {
    const { component, host } = await render(Page);
    expect(host.textContent).not.toContain('text');
    const registry = createFlowInjector().get(PortalRegistry);
    registry.add('root', { template: component.template(), injector: TestBed.inject(Injector) })();
    expect(registry.entries('root')()).toEqual([]);
  });
});
