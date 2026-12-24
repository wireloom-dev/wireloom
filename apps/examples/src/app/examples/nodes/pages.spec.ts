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
import BrokenNodes from './broken-nodes/broken-nodes';
import CustomNode from './custom-node/custom-node';
import DefaultNodeOverwrite from './default-node-overwrite/default-node-overwrite';
import DetachedHandle from './detached-handle/detached-handle';
import DragHandle from './drag-handle/drag-handle';
import DragThreshold from './drag-threshold/drag-threshold';
import Hidden from './hidden/hidden';
import MovingHandles from './moving-handles/moving-handles';
import Nesting from './nesting/nesting';
import NodeResizer from './node-resizer/node-resizer';
import NodeSelectionBug from './node-selection-bug/node-selection-bug';
import NodeToolbar from './node-toolbar/node-toolbar';
import NodeTypeChange from './node-type-change/node-type-change';
import NodeTypesObjectChange from './node-types-object-change/node-types-object-change';
import Subflow from './subflow/subflow';
import UpdateNode from './update-node/update-node';
import ZIndexMode from './z-index-mode/z-index-mode';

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

async function choose(select: HTMLElement | undefined, value: string): Promise<void> {
  if (select?.tagName !== 'SELECT') throw new Error('The page has no such list.');
  (select as HTMLSelectElement).value = value;
  select.dispatchEvent(new Event('change'));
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

it('custom-node: the node writes its color, and the background follows', async () => {
  await open(CustomNode);
  expect(nodes()).toHaveLength(4);
  const picker = all('input[type="color"]')[0] as HTMLInputElement;
  picker.value = '#ff0000';
  picker.dispatchEvent(new Event('input'));
  await expect.poll(() => node('2')?.querySelector('strong')?.textContent).toBe('#ff0000');
  expectClean();
});

it('default-node-overwrite: draws every node with the template, and reports the unknown type', async () => {
  await open(DefaultNodeOverwrite);
  expect(texts(nodes())).toEqual(['Custom node', 'Custom node']);
  await expect.poll(readout).toContain('unregistered');
  expectClean();
});

it('node-type-change: a node is drawn as its new type', async () => {
  await open(NodeTypeChange);
  const handles = (): number | undefined => node('2')?.querySelectorAll('.angular-flow__handle').length;
  expect(handles()).toBe(1);
  await press('change type');
  await expect.poll(handles).toBe(2);
  expectClean();
});

it('node-types-object-change: a new object of types redraws the nodes', async () => {
  await open(NodeTypesObjectChange);
  expect(texts(nodes())).toEqual(['Input', 'A', 'B Node']);
  await press('change type');
  await expect.poll(() => texts(nodes())).toEqual(['Input', 'A Node', 'B']);
  expectClean();
});

it('update-node: renames, hides and moves one node', async () => {
  await open(UpdateNode);
  await enter('label', 'Renamed');
  await expect.poll(() => node('1')?.textContent.trim()).toBe('Renamed');
  const before = node('1')?.style.transform;
  await press('update position');
  await expect.poll(() => node('1')?.style.transform).not.toBe(before);
  await enter('hidden', true);
  await expect.poll(nodes).toHaveLength(1);
  expect(all('.angular-flow__edge')).toHaveLength(0);
  expectClean();
});

it('drag-handle: the node is dragged by its grip and not by the rest of it', async () => {
  await open(DragHandle);
  const place = (): string | undefined => node('2')?.style.transform;
  const start = place();
  await drag(node('2')?.querySelector('.grip-row'), 100);
  expect(place()).toBe(start);
  await drag(node('2')?.querySelector('.grip'), 100);
  await expect.poll(place).not.toBe(start);
  expectClean();
});

it('drag-threshold: its options change while it runs', async () => {
  await open(DragThreshold);
  await enter('nodeDragThreshold', '20');
  await enter('paneDragThreshold', '30');
  await enter('snapGrid size', '25');
  await enter('selectionOnDrag', false);
  await choose(all('select')[0], '[2]');
  await press('clear');
  expect(all('li')).toHaveLength(0);
  const start = node('2')?.style.transform;
  await drag(node('2'), 10);
  expect(node('2')?.style.transform).toBe(start);
  await enter('nodeDragThreshold', '1');
  await enter('snapGrid size', '0');
  await drag(node('2'), 100);
  await expect.poll(() => node('2')?.style.transform).not.toBe(start);
  expectClean();
});

it('hidden: shows and hides what is in the arrays', async () => {
  await open(Hidden);
  expect(nodes()).toHaveLength(0);
  await enter('isHidden', false);
  await expect.poll(nodes).toHaveLength(4);
  await expect.poll(() => all('.angular-flow__edge')).toHaveLength(3);
  await enter('isHidden', true);
  await expect.poll(nodes).toHaveLength(0);
  expectClean();
});

it('subflow: places children in their parents, hides them and moves one to another', async () => {
  await open(Subflow);
  expect(nodes()).toHaveLength(11);
  await expect.poll(() => node('4b')?.textContent).toContain('x:100 y:60');
  await press('change parent');
  await expect.poll(() => node('4b1')?.textContent).not.toContain('x:40 y:20');
  await press('toggle child nodes');
  await expect.poll(nodes).toHaveLength(5);
  await press('toggle child nodes');
  await press('update node internals');
  await press('toObject');
  expect(readout()).toBe('11 nodes, 7 edges');
  expectClean();
});

it('z-index-mode: the mode is chosen while it runs', async () => {
  await open(ZIndexMode);
  expect(nodes()).toHaveLength(9);
  const stack = (id: string): number => Number(node(id)?.style.zIndex);
  await choose(all('select')[0], 'manual');
  await point('B');
  expect(stack('B')).toBe(stack('C'));
  await choose(all('select')[0], 'auto');
  await expect.poll(() => stack('B')).toBeGreaterThan(stack('C'));
  expectClean();
});

it('nesting: adds a child to a parent after the start', async () => {
  await open(Nesting);
  await expect.poll(() => node('999')?.textContent.trim()).toBe('Added later');
  expect(nodes()).toHaveLength(10);
  await press('changeParent 4b1 → 4');
  expect(nodes()).toHaveLength(10);
  expectClean();
});

it('moving-handles: draws ten nodes with moving handles', async () => {
  await open(MovingHandles);
  expect(nodes()).toHaveLength(11);
  expect(node('0')?.querySelectorAll('.angular-flow__handle')).toHaveLength(3);
  expectClean();
});

it('detached-handle: the handle has a button', async () => {
  await open(DetachedHandle);
  expect(all('.angular-flow__handle button')).toHaveLength(3);
  expectClean();
});

it('node-resizer: has controls, and snaps to the grid when asked', async () => {
  await open(NodeResizer);
  await expect.poll(() => all('.angular-flow__resize-control').length).toBeGreaterThan(0);
  await press('snapToGrid: off');
  expect(button('snapToGrid: on')).toBeDefined();
  expectClean();
});

it('node-toolbar: shows the toolbars, and one of them copies and deletes its node', async () => {
  await open(NodeToolbar);
  expect(nodes()).toHaveLength(13);
  await expect.poll(() => all('.angular-flow__node-toolbar')).toHaveLength(12);
  await press('copy');
  await expect.poll(nodes).toHaveLength(14);
  await press('delete');
  await expect.poll(nodes).toHaveLength(13);
  expectClean();
});

it('broken-nodes: renders without applying a change', async () => {
  await open(BrokenNodes);
  expect(nodes()).toHaveLength(4);
  await expect.poll(() => all('.angular-flow__edge')).toHaveLength(2);
  expectClean();
});

it('node-selection-bug: nodes added as selected are selected', async () => {
  await open(NodeSelectionBug);
  await press('Click me to add nodes that are already selected.');
  await expect.poll(nodes).toHaveLength(3);
  expect(all('.angular-flow__node.selected')).toHaveLength(2);
  await press('Click me to add nodes that are already selected.');
  await expect.poll(nodes).toHaveLength(5);
  expect(all('.angular-flow__node.selected')).toHaveLength(2);
  expectClean();
});
