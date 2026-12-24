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
import FlowPlugin from './flow-plugin/flow-plugin';
import HostDirectives from './host-directives/host-directives';
import Middlewares from './middlewares/middlewares';
import MultiSetNodes from './multi-set-nodes/multi-set-nodes';
import SetNodesBatching from './set-nodes-batching/set-nodes-batching';
import UseConnection from './use-connection/use-connection';
import UseKeyPress from './use-key-press/use-key-press';
import UseNodeConnections from './use-node-connections/use-node-connections';
import UseNodesData from './use-nodes-data/use-nodes-data';
import UseNodesInit from './use-nodes-init/use-nodes-init';
import UseOnSelectionChange from './use-on-selection-change/use-on-selection-change';
import UseReactFlow from './use-react-flow/use-react-flow';
import UseUpdateNodeInternals from './use-update-node-internals/use-update-node-internals';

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

/** Presses on an element, moves the pointer to the right and lets go. */
async function drag(element: Element | null | undefined, distance: number): Promise<void> {
  if (!element) throw new Error('There is nothing to drag.');
  // A node is hidden until it is measured, which a browser does after the page is stable.
  await expect.poll(() => element.closest<HTMLElement>('.angular-flow__node')?.style.visibility).not.toBe('hidden');
  const { left, top, width, height } = element.getBoundingClientRect();
  const x = left + width / 2;
  const y = top + height / 2;
  const at = (clientX: number, buttons: number): PointerEventInit => ({
    bubbles: true,
    pointerId: 1,
    pointerType: 'mouse',
    isPrimary: true,
    button: 0,
    buttons,
    clientX,
    clientY: y,
  });
  element.dispatchEvent(new PointerEvent('pointerdown', at(x, 1)));
  for (const part of [0.5, 1]) element.dispatchEvent(new PointerEvent('pointermove', at(x + part * distance, 1)));
  element.dispatchEvent(new PointerEvent('pointerup', at(x + distance, 0)));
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

it('use-react-flow: the instance adds, replaces and deletes', async () => {
  await open(UseReactFlow);
  expect(nodes()).toHaveLength(4);
  await expect.poll(() => all('.angular-flow__edge')).toHaveLength(3);
  await press('add node');
  await expect.poll(nodes).toHaveLength(5);
  await press('reset nodes');
  await press('deleteSomeElements');
  await expect.poll(nodes).toHaveLength(3);
  await press('setNodes');
  await expect.poll(() => texts(nodes())).toEqual(['Node a', 'Node b']);
  await press('updateNode');
  await press('useNodes');
  expect(readout()).toBe('2 nodes, 1 edges');
  expectClean();
});

it('use-connection: says that no connection is being made', async () => {
  await open(UseConnection);
  expect(readout()).toBe('no connection');
  expectClean();
});

it('use-key-press: follows the keys', async () => {
  await open(UseKeyPress);
  const states = (): string[] => texts(all('output'));
  expect(states()).toEqual(['released', 'released', 'released']);
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Shift', code: 'ShiftLeft', bubbles: true }));
  await expect.poll(states).toEqual(['released', 'pressed', 'released']);
  document.dispatchEvent(new KeyboardEvent('keyup', { key: 'Shift', code: 'ShiftLeft', bubbles: true }));
  await expect.poll(states).toEqual(['released', 'released', 'released']);
  expectClean();
});

it('use-node-connections: every handle counts its connections', async () => {
  await open(UseNodeConnections);
  const counts = (id: string): string[] => texts([...(node(id)?.querySelectorAll<HTMLElement>('.count') ?? [])]);
  await expect.poll(() => counts('1')).toEqual(['0', '2']);
  expect(counts('4')).toEqual(['0', '0', '1', '1']);
  expectClean();
});

it('use-nodes-data: the text goes through the graph', async () => {
  await open(UseNodesData);
  await expect.poll(() => node('3a')?.textContent).toContain('HELLO');
  const field = node('1')?.querySelector('input');
  if (!field) throw new Error('The node has no field.');
  field.value = 'angular';
  field.dispatchEvent(new Event('input'));
  await expect.poll(() => node('3b')?.textContent).toContain('ANGULAR');
  expectClean();
});

it('use-nodes-init: true again when a new node is measured', async () => {
  await open(UseNodesInit);
  await expect.poll(readout).toBe('nodes initialized: true');
  await press('add node');
  await expect.poll(nodes).toHaveLength(4);
  await expect.poll(readout).toBe('nodes initialized: true');
  expectClean();
});

it('use-on-selection-change: every logger hears the selection', async () => {
  await open(UseOnSelectionChange);
  await point('1');
  await expect.poll(() => texts(all('output'))).toEqual(['Logger 1: 1', 'Logger 2: 1']);
  await press('Disable Logger 2');
  await point('2');
  await expect.poll(() => texts(all('output'))).toEqual(['Logger 1: 2']);
  expectClean();
});

it('use-update-node-internals: a node gets another handle', async () => {
  await open(UseUpdateNodeInternals);
  const handles = (): number | undefined => node('1')?.querySelectorAll('.angular-flow__handle').length;
  expect(handles()).toBe(2);
  await press('add handle');
  await expect.poll(handles).toBe(3);
  expectClean();
});

it('middlewares: a ticked box keeps the nodes inside its range', async () => {
  await open(Middlewares);
  const x = (): number => Number(/translate\((-?[\d.]+)px/.exec(node('a')?.style.transform ?? '')?.[1]);
  await press('queue multiple setNodes calls');
  await expect.poll(x).toBe(2250);
  await enter('Restrict X', true);
  await press('queue multiple setNodes calls');
  await expect.poll(x).toBe(500);
  await press('queue multiple updateNode calls');
  await expect.poll(x).toBe(500);
  expectClean();
});

it('set-nodes-batching: transact makes one transaction of the calls', async () => {
  await open(SetNodesBatching);
  await press('queue multiple setNodes calls');
  await expect.poll(readout).toBe('4 transactions');
  await press('the same calls in transact');
  await expect.poll(readout).toBe('5 transactions');
  expect(nodes()).toHaveLength(3);
  expectClean();
});

it('multi-set-nodes: writes a hundred nodes and their edges', async () => {
  await open(MultiSetNodes);
  expect(nodes()).toHaveLength(100);
  await press('set nodes');
  await expect.poll(() => node('99')?.textContent.trim()).toBe('node set');
  await press('update nodes');
  await expect.poll(() => node('99')?.textContent.trim()).toBe('node update');
  await press('update edges');
  await expect.poll(() => document.body.textContent).toContain('edge update');
  expectClean();
});

it('host-directives: the grip drags its node, and the button in a node does not', async () => {
  await open(HostDirectives);
  const place = (id: string): string | undefined => node(id)?.style.transform;
  const start = place('2');
  await drag(node('2')?.querySelector('button'), 100);
  expect(place('2')).toBe(start);
  await press('clicks 0');
  await expect.poll(() => node('2')?.textContent.trim()).toBe('clicks 1');
  // The click selected the node as well, and neither write took the other one away.
  expect(node('2')?.classList.contains('selected')).toBe(true);
  await press('clicks 1');
  await expect.poll(() => node('2')?.textContent.trim()).toBe('clicks 2');
  const grabbed = place('1');
  await drag(node('1')?.querySelector('app-grip'), 100);
  await expect.poll(() => place('1')).not.toBe(grabbed);
  expectClean();
});

it('flow-plugin: takes back what was done, and does it again', async () => {
  await open(FlowPlugin);
  const place = (): string | undefined => node('2')?.style.transform;
  const start = place();
  expect((button('undo') as HTMLButtonElement).disabled).toBe(true);
  await drag(node('2'), 100);
  await expect.poll(place).not.toBe(start);
  const moved = place();
  await press('undo');
  await expect.poll(place).toBe(start);
  await press('redo');
  await expect.poll(place).toBe(moved);
  expectClean();
});
