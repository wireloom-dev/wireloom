import {
  ApplicationRef,
  Component,
  Directive,
  Injector,
  ViewContainerRef,
  ViewEncapsulation,
  inject,
} from '@angular/core';
import { bootstrapApplication, provideClientHydration, type BootstrapContext } from '@angular/platform-browser';
import { provideServerRendering, renderApplication } from '@angular/platform-server';
import { FlowProvider, NodesState, WlPortal, Wireloom } from '@wireloom/core';
import { Page, bound } from './flow.test-d';

/** What a plugin draws in the viewport: guides, a cursor, a menu. */
@Component({
  selector: 'app-guides',
  imports: [WlPortal],
  template: `<b class="guide" *wlPortal="'viewport-front'">{{ ids().length }}</b>`,
  encapsulation: ViewEncapsulation.None,
  host: { style: 'display: none' },
})
class Guides {
  protected readonly ids = inject(NodesState).ids;
}

/** A directive has no template, so it makes a component beside the flow, which finds the flow through its injector. */
@Directive({ selector: 'wire-loom[appGuides], wl-flow-provider[appGuides]' })
class WithGuides {
  constructor() {
    inject(ViewContainerRef).createComponent(Guides, { injector: inject(Injector) });
  }
}

@Component({
  selector: 'app-root',
  imports: [WithGuides, Wireloom],
  template: `<wire-loom appGuides style="display: block; width: 800px; height: 600px" ${bound} />`,
})
class OnFlow extends Page {}
@Component({
  selector: 'app-root',
  imports: [FlowProvider, WithGuides, Wireloom],
  template: `<wl-flow-provider appGuides
    ><wire-loom style="display: block; width: 800px; height: 600px" ${bound}
  /></wl-flow-provider>`,
})
class OnProvider extends Page {}

describe('what a directive adds to the viewport', () => {
  it.each([OnFlow, OnProvider])('is there on the server, and is taken over without a mismatch', async (page) => {
    const providers = [provideClientHydration()];
    const html = await renderApplication(
      (context: BootstrapContext) =>
        bootstrapApplication(page, { providers: [provideServerRendering(), ...providers] }, context),
      { document: '<html><head></head><body><app-root></app-root></body></html>', url: '/' },
    );
    const parsed = new DOMParser().parseFromString(html, 'text/html');
    document.body.replaceChildren(...[...parsed.body.childNodes].map((node) => document.importNode(node, true)));
    const guide = document.querySelector('.angular-flow__viewport .guide');
    expect(guide?.textContent).toBe('3');
    const errors = vi.spyOn(console, 'error');
    const app = await bootstrapApplication(page, { providers });
    await app.injector.get(ApplicationRef).whenStable();
    expect(document.querySelectorAll('.guide')).toHaveLength(1);
    expect(document.querySelector('.guide')).toBe(guide);
    expect(errors).not.toHaveBeenCalled();
    app.destroy();
    errors.mockRestore();
    document.body.replaceChildren();
  });
});
