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
import DevTools from './dev-tools/dev-tools';
import ExternalStateService from './external-state-service/external-state-service';
import ExternalStateSignalStore from './external-state-signal-store/external-state-signal-store';
import Layouting from './layouting/layouting';
import MathFlow from './math/math';
import RgbFlow from './rgb-flow/rgb-flow';
import Screenshot from './screenshot/screenshot';
import Stress from './stress/stress';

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
const node = (id: string): HTMLElement | undefined => all(`.angular-flow__node[data-id="${id}"]`)[0];
const texts = (elements: HTMLElement[]): string[] => elements.map((element) => element.textContent.trim());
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

/** Types into a field, or ticks a box. */
async function enter(label: string, value: string | boolean): Promise<void> {
  const field = all('label').find((element) => element.textContent.trim().startsWith(label));
  const input = field?.querySelector('input');
  if (!input) throw new Error(`The page has no field "${label}".`);
  if (typeof value === 'boolean') {
    input.checked = value;
    input.dispatchEvent(new Event('change'));
  } else {
    input.value = value;
    input.dispatchEvent(new Event('input'));
  }
  await app?.whenStable();
}

/** Presses on a node as a mouse does. */
async function point(id: string): Promise<void> {
  const element = node(id);
  if (!element) throw new Error(`The page has no node "${id}".`);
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

it('external-state-signal-store: the store holds the graph and the selection', async () => {
  await open(ExternalStateSignalStore);
  expect(nodes()).toHaveLength(7);
  await expect.poll(() => all('.angular-flow__edge')).toHaveLength(6);
  expect(readout()).toBe('nothing selected');
  await point('2');
  await expect.poll(readout).toBe('selected: 2');
  expect(node('2')?.classList).toContain('selected');
  expectClean();
});

it('external-state-service: the service changes the flow', async () => {
  await open(ExternalStateService);
  const place = node('1')?.style.transform;
  await press('shuffle positions');
  await expect.poll(() => node('1')?.style.transform).not.toBe(place);
  await press('toggle dark');
  await expect.poll(() => node('1')?.classList.contains('dark')).toBe(true);
  await press('log');
  expect(readout()).toBe('4 nodes, 3 edges');
  await press('reset');
  await expect.poll(nodes).toHaveLength(0);
  expectClean();
});

it('math: the result follows the values and the operator', async () => {
  await open(MathFlow);
  const result = (): string | undefined => node('4')?.textContent.trim();
  await expect.poll(result).toBe('10 + 30 = 40');
  await press('*');
  await expect.poll(result).toBe('10 * 30 = 300');
  await enter('Value', '5');
  await expect.poll(result).toBe('5 * 30 = 150');
  expectClean();
});

it('rgb-flow: a slider changes the colour and the label of its edge', async () => {
  await open(RgbFlow);
  await expect.poll(readout).toBe('rgb(100, 150, 100)');
  await enter('red', '200');
  await expect.poll(readout).toBe('rgb(200, 150, 100)');
  await expect.poll(() => texts(all('.angular-flow__edge text'))).toContain('200');
  expectClean();
});

it('layouting: lays the graph out in both directions', async () => {
  await open(Layouting);
  const place = (id: string): [number, number] => {
    const [, x, y] = /translate\((-?[\d.]+)px(?:, (-?[\d.]+)px)?\)/.exec(node(id)?.style.transform ?? '') ?? [];
    return [Number(x), Number(y ?? 0)];
  };
  await expect.poll(() => place('2')[1]).toBe(100);
  await press('horizontal layout');
  await expect.poll(() => place('2')[0]).toBe(200);
  await press('change marker');
  await press('unselect nodes');
  await press('fitView');
  await press('fitView partially');
  expectClean();
});

it('stress: renders 625 nodes and replaces them', { timeout: 60_000 }, async () => {
  await open(Stress);
  expect(nodes()).toHaveLength(625);
  await press('add element');
  await expect.poll(nodes).toHaveLength(626);
  await press('update elements');
  await expect.poll(() => nodes().length).toBeLessThanOrEqual(100);
  await press('re-mount');
  await expect.poll(() => nodes().length).toBeGreaterThan(0);
  expectClean();
});

it('dev-tools: shows the nodes and the changes', async () => {
  await open(DevTools);
  await press('Node Inspector');
  await expect.poll(() => all('.info')).toHaveLength(4);
  await press('Change Logger');
  await point('2a');
  await expect.poll(() => document.querySelector('[aria-label="Changes"]')?.textContent).toContain('node 2a: select');
  expectClean();
});

it('screenshot: makes a picture of the document', async () => {
  await open(Screenshot);
  await press('Screenshot');
  const link = all('a[download]')[0];
  const svg = decodeURIComponent(link?.getAttribute('href')?.split(',')[1] ?? '');
  expect(svg).toContain('<svg ');
  expect(svg).toContain('>Node 4</text>');
  expect(all('img[alt="Picture of the flow"]')).toHaveLength(1);
  expectClean();
});
