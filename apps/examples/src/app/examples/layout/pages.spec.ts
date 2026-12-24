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
import AutoLayoutGroups from './auto-layout-groups/auto-layout-groups';
import AutoLayoutLarge from './auto-layout-large/auto-layout-large';
import AutoLayoutPage from './auto-layout/auto-layout';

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
const node = (id: string): HTMLElement | undefined => all(`.angular-flow__node[data-id="${id}"]`)[0];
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

const place = (id: string): string => node(id)?.style.transform ?? '';

it('auto-layout: an engine puts the nodes in their places, and turns them', async () => {
  await open(AutoLayoutPage);
  expect(nodes()).toHaveLength(11);
  const before = place('5');
  await press('tree');
  await vi.waitFor(() => {
    expect(readout()).toBe('done');
    expect(place('5')).not.toBe(before);
  });
  const vertical = place('5');
  await press('turn to LR');
  await vi.waitFor(() => {
    expect(readout()).toBe('done');
    expect(place('5')).not.toBe(vertical);
  });
  expect(node('2')?.querySelector('.angular-flow__handle-right')).not.toBeNull();
  expect(output).toEqual([]);
});

it('auto-layout-groups: a new node finds its place in a group that grows', async () => {
  await open(AutoLayoutGroups);
  const width = () => parseFloat(node('one')?.style.width ?? '');
  await vi.waitFor(() => {
    expect(width()).toBeGreaterThan(0);
  });
  const before = width();
  await press('add to the first group');
  await vi.waitFor(() => {
    expect(nodes()).toHaveLength(8);
    expect(width()).toBeGreaterThan(before);
  });
  expect(output).toEqual([]);
});

// What the buttons do needs the worker of a real build: e2e/examples/layout.spec.ts.
it('auto-layout-large: shows the graph it starts with', async () => {
  await open(AutoLayoutLarge);
  expect(nodes()).toHaveLength(25);
  expect(readout()).toContain('longest frame while computing');
  expect(output).toEqual([]);
});
