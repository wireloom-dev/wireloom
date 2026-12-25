// A smoke test for each page of this group: rendered on the server, taken over in the browser without a
// word on the console and without replacing an element, and then used once.
import { APP_ID, reflectComponentType, type ApplicationRef, type Type } from '@angular/core';
import {
  bootstrapApplication,
  provideClientHydration,
  withNoIncrementalHydration,
  type BootstrapContext,
} from '@angular/platform-browser';
import { provideServerRendering, renderApplication } from '@angular/platform-server';
import { ManualClock, provideWireloomTesting } from '@wireloom/core/testing';
import CanvasEdges from './canvas-edges/canvas-edges';
import CanvasLevelOfDetail from './canvas-level-of-detail/canvas-level-of-detail';
import { fakeContext } from './fake-context';

// The server render replaces classes of the page; `Node` is put back for what runs next.
const BrowserNode = globalThis.Node;
const canvas = HTMLCanvasElement.prototype;

// jsdom lays nothing out, so no node would be measured and no edge drawn. There, the testing providers give
// every node a size, and frames come when a test says so. A real browser measures by itself.
const clock = new ManualClock();
const measuring = navigator.userAgent.includes('jsdom') ? [provideWireloomTesting({ clock })] : [];

// Each page is an application of its own on this one document, so each needs an id of its own.
let served = 0;
const output: unknown[][] = [];
let app: ApplicationRef | undefined;

beforeEach(() => {
  output.length = 0;
  vi.spyOn(canvas, 'getContext').mockReturnValue(fakeContext());
  for (const method of ['error', 'warn', 'log', 'info', 'debug'] as const) {
    vi.spyOn(console, method).mockImplementation((...message: unknown[]) => {
      // What Angular says about itself on every development start.
      if (!/^Angular (is running in development mode|hydrated )/.test(String(message[0]))) output.push(message);
    });
  }
});

afterEach(() => {
  app?.destroy();
  app = undefined;
  document.body.replaceChildren();
  vi.restoreAllMocks();
});

const all = (selector: string): HTMLElement[] => [...document.querySelectorAll<HTMLElement>(selector)];
const nodes = (): HTMLElement[] => all('.angular-flow__node');
const readout = (): string => all('output')[0]?.textContent.trim() ?? '';

/** Serves a page as a server would, and lets the browser take it over. */
async function open(page: Type<unknown>): Promise<string> {
  const tag = reflectComponentType(page)?.selector ?? '';
  const providers = [
    provideClientHydration(withNoIncrementalHydration()),
    { provide: APP_ID, useValue: `example-${String(++served)}` },
  ];
  const html = await renderApplication(
    (context: BootstrapContext) =>
      bootstrapApplication(page, { providers: [provideServerRendering(), ...providers] }, context),
    { document: `<html><head></head><body><${tag}></${tag}></body></html>`, url: '/' },
  );
  globalThis.Node = BrowserNode;
  const parsed = new DOMParser().parseFromString(html, 'text/html');
  document.body.replaceChildren(...[...parsed.body.childNodes].map((child) => document.importNode(child, true)));
  // The SVG of the edges goes when the canvas has drawn them. Everything else stays.
  const server = all('body *:not(script)').filter((element) => !element.closest('.angular-flow__edges'));
  app = await bootstrapApplication(page, { providers: [...providers, ...measuring] });
  await app.whenStable();
  expect(server.filter((element) => !element.isConnected).map((element) => element.outerHTML.slice(0, 120))).toEqual(
    [],
  );
  return html;
}

function button(name: string): HTMLElement {
  const found = all('button').find((element) => element.textContent.trim() === name);
  if (!found) throw new Error(`The page has no button "${name}".`);
  return found;
}

async function press(name: string): Promise<void> {
  button(name).click();
  await app?.whenStable();
}

it('canvas-edges: the server sends every edge as SVG, and the canvas takes all but the one with a template', async () => {
  const html = await open(CanvasEdges);
  expect(html.match(/class="[^"]*angular-flow__edge /g)).toHaveLength(5);
  expect(nodes()).toHaveLength(10);
  expect(all('canvas')).toHaveLength(1);
  expect(all('.angular-flow__edge').map((edge) => edge.getAttribute('data-id'))).toEqual(['5']);
  await press('light or dark');
  expect(all('wire-loom')[0]?.classList.contains('dark')).toBe(true);
  expect(readout()).toBe('selected: none');
  expect(output).toEqual([]);
});

it('canvas-level-of-detail: takes the elements of nodes that are too small, and brings them back', async () => {
  await open(CanvasLevelOfDetail);
  expect(nodes()).toHaveLength(240);
  await press('see all');
  await vi.waitFor(() => {
    expect(nodes()).toEqual([]);
  });
  await press('come close');
  // They come back in slices, one per frame, and each try here is one frame: a second is not enough on a busy computer.
  await vi.waitFor(
    () => {
      clock.advance(16);
      expect(nodes()).toHaveLength(240);
    },
    { timeout: 4000 },
  );
  expect(output).toEqual([]);
});
