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
import { provideWireloomTesting } from '@wireloom/core/testing';
import RoutedEdgesLarge from './routed-edges-large/routed-edges-large';
import RoutedEdges from './routed-edges/routed-edges';

// The server render replaces the global `Node` of the page; put it back for what runs next.
const BrowserNode = globalThis.Node;

// jsdom lays nothing out, so no node would be measured and no edge drawn. There, the testing providers give
// every node a size. A real browser measures by itself.
const measuring = navigator.userAgent.includes('jsdom') ? [provideWireloomTesting()] : [];

// Each page is an application of its own on this one document, so each needs an id of its own.
let count = 0;
const output: unknown[][] = [];
let app: ApplicationRef | undefined;

beforeEach(() => {
  output.length = 0;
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
const path = (id: string): string =>
  document.querySelector(`.angular-flow__edge[data-id="${id}"] .angular-flow__edge-path`)?.getAttribute('d') ?? '';
/** What was drawn for an edge before the browser took over. */
const served = new Map<string, string>();
const readout = (): string => all('output')[0]?.textContent.trim() ?? '';

/** Serves a page as a server would, and lets the browser take it over. */
async function open(page: Type<unknown>): Promise<void> {
  const tag = reflectComponentType(page)?.selector ?? '';
  const providers = [
    provideClientHydration(withNoIncrementalHydration()),
    { provide: APP_ID, useValue: `example-${String(++count)}` },
  ];
  const html = await renderApplication(
    (context: BootstrapContext) =>
      bootstrapApplication(page, { providers: [provideServerRendering(), ...providers] }, context),
    { document: `<html><head></head><body><${tag}></${tag}></body></html>`, url: '/' },
  );
  globalThis.Node = BrowserNode;
  const parsed = new DOMParser().parseFromString(html, 'text/html');
  document.body.replaceChildren(...[...parsed.body.childNodes].map((child) => document.importNode(child, true)));
  const server = all('body *:not(script)');
  served.clear();
  for (const edge of all('.angular-flow__edge')) served.set(edge.dataset['id'] ?? '', path(edge.dataset['id'] ?? ''));
  app = await bootstrapApplication(page, { providers: [...providers, ...measuring] });
  await app.whenStable();
  expect(server.filter((element) => !element.isConnected).map((element) => element.outerHTML.slice(0, 120))).toEqual(
    [],
  );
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

it('routed-edges: the edges have their ways on the server already, and turn at the nodes in between', async () => {
  await open(RoutedEdges);
  expect(nodes()).toHaveLength(9);
  // Round corners, which a straight line has none of.
  expect(served.get('Web-Reports')).toContain('Q');
  expect(path('Web-Reports')).toContain('Q');
  expect(path('Reports-Archive')).toContain('Q');
  // An arc for each bridge.
  expect(all('.angular-flow__edge').some((edge) => path(edge.dataset['id'] ?? '').includes('C'))).toBe(true);
  expect(button('undo').hasAttribute('disabled')).toBe(true);
  expect(output).toEqual([]);
});

// The worker needs a real build: e2e/examples/routing.spec.ts.
it('routed-edges-large: shows more nodes with routed edges', async () => {
  await open(RoutedEdgesLarge);
  expect(nodes()).toHaveLength(25);
  expect(readout()).toContain('edges another way');
  expect(path('0-33')).toBe('');
  expect(path('0-3')).toContain('Q');
  await press('25 nodes');
  expect(path('0-3')).toContain('Q');
  expect(output).toEqual([]);
});
