// Fit view with real layout: what the user sees in each frame, and what hydration does to a fitted page.
import { Component, InjectionToken, ViewEncapsulation, inject, signal, viewChild } from '@angular/core';
import { bootstrapApplication, provideClientHydration, type BootstrapContext } from '@angular/platform-browser';
import { provideServerRendering, renderApplication } from '@angular/platform-server';
import type { Node } from '@wireloom/kernel';
import { FitViewController, ViewportState } from '../contracts';
import { WlFlow } from '../flow';
import { WlNodeView } from '../node';
import { ShownNodes, change } from '../node/shown-nodes.test-d';
import { render, testNode } from '../testing-internal';
import { WlViewport } from '../viewport';

@Component({ selector: 'app-parts', template: '' })
class Parts {
  readonly controller = inject(FitViewController);
  readonly viewport = inject(ViewportState);
}

const bare: readonly Node[] = [
  { id: 'a', position: { x: -200, y: -100 }, data: {} },
  { id: 'b', position: { x: 700, y: 400 }, data: {} },
];
const NODES = new InjectionToken<readonly Node[]>('the nodes of the page', { factory: () => bare });

@Component({
  selector: 'app-page',
  imports: [Parts, ShownNodes, WlFlow, WlNodeView, WlViewport],
  template: `
    <div style="width: 600px; height: 400px; margin: 20px">
      <section wlFlow [(appNodes)]="nodes" fitView width="600" height="400">
        <article wlViewport>
          @for (node of nodes(); track node.id) {
            <div wlNodeView class="card" [id]="node.id"></div>
          }
        </article>
        <app-parts />
      </section>
    </div>
  `,
  styles: '.card { min-width: 100px; min-height: 40px }',
  styleUrl: '../../../styles/primitives.css',
  encapsulation: ViewEncapsulation.None,
})
class Page {
  readonly nodes = signal(inject(NODES));
  readonly parts = viewChild.required(Parts);
}

/** Watches what was painted: a frame callback finds what the frame before has left on the screen. */
function watchFrames(host: HTMLElement) {
  const frames: boolean[] = [];
  let on = true;
  const look = (): void => {
    if (!on) return;
    const flow = host.querySelector('section')?.getBoundingClientRect();
    const cards = [...host.querySelectorAll('.card')].filter((card) => getComputedStyle(card).visibility === 'visible');
    if (flow && cards.length > 0) {
      frames.push(
        cards.length === 2 &&
          cards.every((card) => {
            const { left, right, top, bottom } = card.getBoundingClientRect();
            return left >= flow.left && right <= flow.right && top >= flow.top && bottom <= flow.bottom;
          }),
      );
    }
    requestAnimationFrame(look);
  };
  look();
  return {
    frames,
    stop: () => {
      on = false;
    },
  };
}

describe('fitView in a browser', () => {
  it('shows all nodes in the first frame that shows any (US-160-01)', async () => {
    const watched = watchFrames(document.body);
    const { component } = await render(Page);
    await vi.waitFor(() => {
      expect(component.parts().viewport.initialized()).toBe(true);
      expect(watched.frames.length).toBeGreaterThan(3);
    });
    watched.stop();
    expect(new Set(watched.frames)).toEqual(new Set([true]));
  });

  it('fits a layout that was written in the same handler before it is painted (US-160-02)', async () => {
    const { component, host } = await render(Page);
    const { controller, viewport } = component.parts();
    await vi.waitFor(() => {
      expect(viewport.initialized()).toBe(true);
    });
    const watched = watchFrames(host);
    component.nodes.update(change('b', { position: { x: -300, y: 500 } }));
    expect(await controller.fitView()).toBe(true);
    await vi.waitFor(() => {
      expect(watched.frames.length).toBeGreaterThan(3);
    });
    watched.stop();
    expect(new Set(watched.frames)).toEqual(new Set([true]));
  });
});

it('hydrates a page the server has fitted without moving it (US-160-03)', async () => {
  const nodes = [testNode('a', -200, -100), testNode('b', 700, 400)];
  const providers = [provideClientHydration(), { provide: NODES, useValue: nodes }];
  const html = await renderApplication(
    (context: BootstrapContext) =>
      bootstrapApplication(Page, { providers: [provideServerRendering(), ...providers] }, context),
    { document: '<html><head></head><body><app-page></app-page></body></html>', url: '/' },
  );
  const parsed = new DOMParser().parseFromString(html, 'text/html');
  document.body.replaceChildren(...[...parsed.body.childNodes].map((node) => document.importNode(node, true)));
  const layer = document.querySelector('article');
  if (!layer) throw new Error('The server has rendered no viewport.');
  // 1000 by 540 in 600 by 400, with 5% free on each side.
  const sent = layer.style.transform;
  expect(sent).toMatch(/scale\(0\.54\)/);
  const seen: string[] = [];
  const observer = new MutationObserver(() => seen.push(layer.style.transform));
  observer.observe(layer, { attributes: true, attributeFilter: ['style'] });
  const app = await bootstrapApplication(Page, { providers });
  const { parts } = app.components[0]?.instance as Page;
  await vi.waitFor(() => {
    expect(parts().viewport.initialized()).toBe(true);
  });
  await app.whenStable();
  await Promise.resolve();
  observer.disconnect();
  expect(document.querySelector('article')).toBe(layer);
  expect(layer.style.transform).toBe(sent);
  expect(seen).toEqual([]);
  app.destroy();
});
