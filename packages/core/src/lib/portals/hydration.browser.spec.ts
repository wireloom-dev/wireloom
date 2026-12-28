import { Component, Directive, inject, input, type EnvironmentProviders, type Type } from '@angular/core';
import { bootstrapAppScopedEarlyEventContract } from '@angular/core/primitives/event-dispatch';
import {
  bootstrapApplication,
  provideClientHydration,
  withNoIncrementalHydration,
  type BootstrapContext,
} from '@angular/platform-browser';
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

/** The same without a portal. */
@Component({
  selector: 'app-root',
  imports: [WlFlow],
  template: '<div wlFlow><button type="button" (click)="(0)">x</button></div>',
})
class Plain {}

/** What `@angular/build` puts at the start of the body of a page that is rendered on a server. */
const contract = '<script type="text/javascript" id="ng-event-dispatch-contract"></script>';

/** Renders a component on a server, in a page as `@angular/build` makes it. */
const serve = (component: Type<unknown>, providers: readonly EnvironmentProviders[], scripts = contract) =>
  renderApplication(
    (context: BootstrapContext) =>
      bootstrapApplication(component, { providers: [provideServerRendering(), ...providers] }, context),
    { document: `<html><head></head><body>${scripts}<app-root></app-root><p>after</p></body></html>`, url: '/' },
  );
const childrenOf = (html: string) =>
  [...new DOMParser().parseFromString(html, 'text/html').body.children]
    .map((child) => child.id || child.localName)
    .filter((name) => name !== 'ng-state');

describe('the script that records events', () => {
  const replay = [provideClientHydration()];

  it('is in an element of its own on a page with a portal, where it changes no path, and records from the start', async () => {
    const html = await serve(Page, replay);
    expect(childrenOf(html)).toEqual(['div', 'app-root', 'p']);
    const { firstElementChild } = new DOMParser().parseFromString(html, 'text/html').body;
    expect([...(firstElementChild?.children ?? [])].map((child) => child.id || child.localName)).toEqual([
      'ng-event-dispatch-contract',
      'script',
    ]);
  });

  it('stays where it is on a page without a portal, and records from the start', async () => {
    expect(childrenOf(await serve(Plain, replay))).toEqual(['ng-event-dispatch-contract', 'script', 'app-root', 'p']);
  });
});

describe('hydration of portals', () => {
  // The spies of one page must not hear the server of the next one.
  afterEach(() => {
    vi.restoreAllMocks();
  });

  // With events to replay Angular adds a second script, without it removes the only one. Neither may change a path.
  it.each([
    { page: 'without scripts', scripts: '', replays: false },
    { page: 'whose script is removed', scripts: contract, replays: false },
    { page: 'with event replay', scripts: contract, replays: true },
  ])('reports nothing and keeps every element in a page $page', async ({ scripts, replays }) => {
    const providers = [replays ? provideClientHydration() : provideClientHydration(withNoIncrementalHydration())];
    const html = await serve(Page, providers, scripts);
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

    // The scripts do not run here. This is what they do.
    if (replays) bootstrapAppScopedEarlyEventContract(document.body, 'ng', ['click'], []);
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
