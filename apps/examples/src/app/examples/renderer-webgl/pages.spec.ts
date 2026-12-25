// A smoke test for the page of this group: rendered on the server, taken over in the browser without a word on the
// console and without replacing a node, and then used once.
import { APP_ID, type ApplicationRef } from '@angular/core';
import {
  bootstrapApplication,
  provideClientHydration,
  withNoIncrementalHydration,
  type BootstrapContext,
} from '@angular/platform-browser';
import { provideServerRendering, renderApplication } from '@angular/platform-server';
import { provideWireloomTesting } from '@wireloom/core/testing';
import { fakeContexts } from './fake-contexts';
import WebglEdges from './webgl-edges/webgl-edges';

// The server render replaces classes of the page; `Node` is put back for what runs next.
const BrowserNode = globalThis.Node;
const canvas = HTMLCanvasElement.prototype;
const all = (selector: string): HTMLElement[] => [...document.querySelectorAll<HTMLElement>(selector)];
let app: ApplicationRef | undefined;

afterEach(() => {
  app?.destroy();
  app = undefined;
  document.body.replaceChildren();
  vi.restoreAllMocks();
});

it('webgl-edges: the server sends SVG, and what draws the edges can be chosen', async () => {
  const output: unknown[][] = [];
  for (const method of ['error', 'warn', 'log', 'info', 'debug'] as const) {
    vi.spyOn(console, method).mockImplementation((...message: unknown[]) => {
      // What Angular says about itself on every development start.
      if (!/^Angular (is running in development mode|hydrated )/.test(String(message[0]))) output.push(message);
    });
  }
  const providers = [
    provideClientHydration(withNoIncrementalHydration()),
    { provide: APP_ID, useValue: 'example-webgl' },
  ];
  const html = await renderApplication(
    (context: BootstrapContext) =>
      bootstrapApplication(WebglEdges, { providers: [provideServerRendering(), ...providers] }, context),
    { document: '<html><head></head><body><app-webgl-edges></app-webgl-edges></body></html>', url: '/' },
  );
  globalThis.Node = BrowserNode;
  expect(html.match(/class="[^"]*angular-flow__edge /g)).toHaveLength(200);
  expect(html).not.toContain('<canvas');

  const asked: string[] = [];
  vi.spyOn(canvas, 'getContext').mockImplementation(fakeContexts(asked));
  const parsed = new DOMParser().parseFromString(html, 'text/html');
  document.body.replaceChildren(...[...parsed.body.childNodes].map((child) => document.importNode(child, true)));
  const before = all('.angular-flow__node');
  // jsdom lays nothing out, so no node would be measured. A real browser measures by itself.
  const measuring = navigator.userAgent.includes('jsdom') ? [provideWireloomTesting()] : [];
  app = await bootstrapApplication(WebglEdges, { providers: [...providers, ...measuring] });
  await app.whenStable();
  expect(all('.angular-flow__node')).toEqual(before);
  expect(all('.angular-flow__edge')).toHaveLength(0);
  expect(asked).toContain('webgl2');

  const choose = async (index: number, value: string) => {
    const select = all('select')[index] as HTMLSelectElement;
    select.value = value;
    select.dispatchEvent(new Event('change'));
    await app?.whenStable();
  };
  await choose(0, 'SVG');
  expect([all('canvas').length, all('.angular-flow__edge').length]).toEqual([0, 200]);
  await choose(0, 'a canvas');
  expect([all('canvas').length, all('.angular-flow__edge').length]).toEqual([1, 0]);
  expect(all('[role="group"][tabindex="0"]').some((stop) => stop.getAttribute('aria-label') === '200 edges')).toBe(
    true,
  );
  expect(output).toEqual([]);
});
