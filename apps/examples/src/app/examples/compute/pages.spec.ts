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
import ForceLayoutPage from './force-layout/force-layout';

// The server render replaces the global `Node` of the page; put it back for what runs next.
const BrowserNode = globalThis.Node;

// jsdom lays nothing out, so no node would be measured and no edge drawn. There, the testing providers give
// every node a size. A real browser measures by itself.
const measuring = navigator.userAgent.includes('jsdom') ? [provideWireloomTesting()] : [];

// Each page is an application of its own on this one document, so each needs an id of its own.
let served = 0;
const output: unknown[][] = [];
let app: ApplicationRef | undefined;

beforeEach(() => {
  output.length = 0;
  // The clock of the testing providers stands still, so the nodes go to their places without a journey.
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('reduced-motion') }));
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
  vi.unstubAllGlobals();
});

const all = (selector: string): HTMLElement[] => [...document.querySelectorAll<HTMLElement>(selector)];
const nodes = (): HTMLElement[] => all('.angular-flow__node');
const readout = (): string => all('output')[0]?.textContent.trim() ?? '';

/** Serves a page as a server would, and lets the browser take it over. */
async function open(page: Type<unknown>): Promise<void> {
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
  const server = all('body *:not(script)');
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

// What the buttons do needs the worker of a real build: e2e/examples/compute.spec.ts.
it('force-layout: shows the graph it starts with, and another one', async () => {
  await open(ForceLayoutPage);
  expect(nodes()).toHaveLength(25);
  expect(readout()).toBe('not arranged yet');
  await press('1000 nodes');
  expect(nodes().length).toBeGreaterThan(25);
  expect(output).toEqual([]);
});
