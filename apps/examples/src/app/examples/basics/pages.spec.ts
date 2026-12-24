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
import Basic from './basic/basic';
import ControlledUncontrolled from './controlled-uncontrolled/controlled-uncontrolled';
import ControlledViewport from './controlled-viewport/controlled-viewport';
import DefaultNodes from './default-nodes/default-nodes';
import Empty from './empty/empty';
import MultiFlows from './multi-flows/multi-flows';
import Overview from './overview/overview';
import Provider from './provider/provider';
import Remount from './remount/remount';
import SaveRestore from './save-restore/save-restore';
import Switch from './switch/switch';

// The server render replaces the global `Node` of the page; put it back for what runs next.
const BrowserNode = globalThis.Node;

// Each page is an application of its own on this one document, so each needs an id of its own.
let served = 0;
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
  document.body.replaceChildren(...[...parsed.body.childNodes].map((node) => document.importNode(node, true)));
  const server = all('body *:not(script)');
  app = await bootstrapApplication(page, { providers });
  await app.whenStable();
  expect(server.filter((element) => !element.isConnected).map((element) => element.outerHTML.slice(0, 120))).toEqual(
    [],
  );
}

async function press(name: string): Promise<void> {
  const button = all('button').find((element) => element.textContent.trim() === name);
  if (!button) throw new Error(`The page has no button "${name}".`);
  button.click();
  await app?.whenStable();
}

/** Presses on an element as a mouse does. */
async function point(element: Element): Promise<void> {
  const { left, top, width, height } = element.getBoundingClientRect();
  const at = { bubbles: true, pointerId: 1, isPrimary: true, clientX: left + width / 2, clientY: top + height / 2 };
  for (const type of ['pointerdown', 'pointerup']) element.dispatchEvent(new PointerEvent(type, at));
  element.dispatchEvent(new MouseEvent('click', at));
  await app?.whenStable();
}

/** Every control of the page has a name, and nothing was written to the console. */
function expectClean(): void {
  const nameless = all('button, input, select, a[href]').filter((element) => {
    const label = element.closest('label')?.textContent ?? element.getAttribute('aria-label') ?? element.textContent;
    return label.trim() === '';
  });
  expect(nameless.map((element) => element.outerHTML)).toEqual([]);
  expect(output).toEqual([]);
}

it('basic: changes its nodes through the flow instance', async () => {
  await open(Basic);
  expect(nodes()).toHaveLength(4);
  await press('set nodes');
  await expect.poll(() => nodes().map((node) => node.textContent.trim())).toEqual(['Node a', 'Node b']);
  await press('toObject');
  expect(all('output')[0]?.textContent).toContain('2 nodes, 1 edges');
  expectClean();
});

it('empty: adds a node to its own signal', async () => {
  await open(Empty);
  expect(nodes()).toHaveLength(0);
  await press('add node');
  expect(nodes().map((node) => node.textContent.trim())).toEqual(['Node: 1']);
  expectClean();
});

it('overview: draws its built-in types with templates', async () => {
  await open(Overview);
  expect(nodes()).toHaveLength(7);
  expect(all('.angular-flow__node strong').map((part) => part.textContent)).toContain('default node');
  expect(all('.angular-flow__node a')).toHaveLength(1);
  expectClean();
});

it('default-nodes: keeps its own state', async () => {
  await open(DefaultNodes);
  expect(nodes()).toHaveLength(4);
  await press('toObject');
  expect(all('output')[0]?.textContent).toContain('4 nodes, 2 edges');
  expectClean();
});

it('controlled-uncontrolled: changes only what the application applies', async () => {
  await open(ControlledUncontrolled);
  const places = (): string =>
    nodes()
      .map((node) => node.style.transform)
      .join();
  const first = places();
  const box = all('input')[0];
  box?.click();
  await press('change pos');
  expect(places()).toBe(first);
  box?.click();
  await press('change pos');
  await expect.poll(places).not.toBe(first);
  expectClean();
});

it('controlled-viewport: keeps two viewports', async () => {
  await open(ControlledViewport);
  const shown = (): string => all('output')[0]?.textContent.replaceAll(/\s+/g, ' ').trim() ?? '';
  expect(shown()).toBe('viewport 1: 0, 0, 1.00');
  await press('update viewport');
  expect(shown()).toBe('viewport 1: 0, 10, 1.00');
  await press('toggle viewport');
  expect(shown()).toBe('viewport 2: 100, 100, 1.50');
  await press('toggle viewport');
  expect(shown()).toBe('viewport 1: 0, 10, 1.00');
  expectClean();
});

it('provider: a component beside the flow reads and writes it', async () => {
  await open(Provider);
  await expect.poll(() => all('app-provider-sidebar li')).toHaveLength(4);
  await press('select all nodes');
  await expect.poll(() => all('.angular-flow__node.selected')).toHaveLength(4);
  expectClean();
});

it('multi-flows: two flows, each with its own state', async () => {
  await open(MultiFlows);
  expect(all('wire-loom')).toHaveLength(2);
  expect(nodes()).toHaveLength(8);
  const [first, second] = all('wire-loom');
  const selected = (flow: Element | undefined) => flow?.querySelectorAll('.angular-flow__node.selected');
  const node = first?.querySelector('.angular-flow__node');
  if (!node) throw new Error('The first flow has no node.');
  await point(node);
  await expect.poll(() => selected(first)).toHaveLength(1);
  expect(selected(second)).toHaveLength(0);
  expectClean();
});

it('switch: swaps its data', async () => {
  await open(Switch);
  expect(nodes()).toHaveLength(4);
  await press('flow b');
  await expect.poll(nodes).toHaveLength(5);
  await press('flow a');
  await expect.poll(nodes).toHaveLength(4);
  expectClean();
});

it('save-restore: brings back what was saved', async () => {
  localStorage.clear();
  await open(SaveRestore);
  await press('restore');
  expect(all('output')[0]?.textContent).toBe('Nothing is saved yet.');
  await press('save');
  await press('add node');
  await expect.poll(nodes).toHaveLength(3);
  await press('restore');
  await expect.poll(nodes).toHaveLength(2);
  localStorage.clear();
  expectClean();
});

it('remount: a new flow replaces the old one', async () => {
  await open(Remount);
  const [first] = all('wire-loom');
  await press('Remount flow (0)');
  expect(all('wire-loom')).toHaveLength(1);
  expect(all('wire-loom')[0]).not.toBe(first);
  await expect.poll(nodes).toHaveLength(4);
  expectClean();
});
