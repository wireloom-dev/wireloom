import { Component, Directive, inject, input } from '@angular/core';
import { bootstrapApplication, provideClientHydration, type BootstrapContext } from '@angular/platform-browser';
import { provideServerRendering, renderApplication } from '@angular/platform-server';
import {
  EDGE_CONTEXT,
  WlEdgeView,
  WlFlow,
  WlPortal,
  WlPortalOutlet,
  injectEdgeContext,
  type EdgeContext,
} from '@wireloom/primitives';
import { EdgeLabel, EdgeLabelRenderer, ViewportPortal } from './index';

@Directive({
  selector: '[appEdge]',
  providers: [
    {
      provide: WlEdgeView,
      useFactory: () => ({ id: inject(EdgeStub).appEdge, labelPosition: () => ({ x: 7, y: 8 }) }),
    },
    { provide: EDGE_CONTEXT, useFactory: () => ({ id: inject(EdgeStub).appEdge }) as Partial<EdgeContext> },
  ],
})
class EdgeStub {
  readonly appEdge = input.required<string>();
}

@Component({ selector: 'app-badge', template: '<em>edge {{ edge.id() }}</em>' })
class Badge {
  protected readonly edge = injectEdgeContext();
}

/** A custom edge with a label of each kind. */
@Component({
  selector: 'app-edge',
  imports: [Badge, EdgeLabel, EdgeLabelRenderer, WlPortal],
  template: `<svg:path d="M0 0L9 9" />
    <wl-edge-label-renderer
      ><p>react <app-badge /></p>
      <p>second</p></wl-edge-label-renderer
    >
    <wl-edge-label x="1" y="2">svelte <app-badge /></wl-edge-label>
    <ng-template wlPortal="edge-labels"
      ><p>own <app-badge /></p
    ></ng-template>`,
})
class CustomEdge {}

@Component({
  selector: 'app-root',
  imports: [CustomEdge, EdgeStub, ViewportPortal, WlFlow, WlPortalOutlet],
  template: `
    <div wlFlow style="position: relative; width: 500px; height: 300px">
      <div wlPortalOutlet="viewport-back"></div>
      <svg>
        @for (id of ['a', 'b', 'c']; track id) {
          <svg:g [appEdge]="id"><app-edge /></svg:g>
        }
      </svg>
      <div class="labels" wlPortalOutlet="edge-labels"></div>
      <div class="front" wlPortalOutlet="viewport-front"></div>
      <wl-viewport-portal>text <b>front</b></wl-viewport-portal>
      <wl-viewport-portal target="back"><b>back</b></wl-viewport-portal>
    </div>
  `,
})
class Page {}

const providers = [provideClientHydration()];

describe('hydration of portals', () => {
  it('reports nothing and keeps every element', async () => {
    const html = await renderApplication(
      (context: BootstrapContext) =>
        bootstrapApplication(Page, { providers: [provideServerRendering(), ...providers] }, context),
      { document: '<html><head></head><body><app-root></app-root></body></html>', url: '/' },
    );
    const parsed = new DOMParser().parseFromString(html, 'text/html');
    document.body.replaceChildren(...[...parsed.body.childNodes].map((node) => document.importNode(node, true)));
    const elements = () => [...document.querySelectorAll('app-root, app-root *')];
    const server = elements();
    const texts = () =>
      [...(document.querySelector('.labels')?.children ?? [])].map((label) => label.textContent.trim());
    const labels = ['a', 'b', 'c'].flatMap((id) => [
      `react edge ${id}`,
      'second',
      `svelte edge ${id}`,
      `own edge ${id}`,
    ]);
    expect(document.querySelector('[ngh]')).not.toBeNull();
    expect(texts().sort()).toEqual([...labels].sort());
    const order = texts();

    const changes: MutationRecord[] = [];
    const observer = new MutationObserver((records) => changes.push(...records));
    observer.observe(document.body, { childList: true, subtree: true });
    const reported = [vi.spyOn(console, 'error'), vi.spyOn(console, 'warn')];
    const app = await bootstrapApplication(Page, { providers });
    await app.whenStable();
    changes.push(...observer.takeRecords());
    observer.disconnect();

    expect(document.querySelector('[ngh]')).toBeNull();
    const now = elements();
    expect(now.length).toBe(server.length);
    expect(now.filter((element, index) => element !== server[index])).toEqual([]);
    const isElement = (node: Node) => node.nodeType === 1;
    expect(changes.flatMap((change) => [...change.addedNodes, ...change.removedNodes]).filter(isElement)).toEqual([]);
    expect(texts()).toEqual(order);
    for (const spy of reported) expect(spy).not.toHaveBeenCalled();
    app.destroy();
  });
});
