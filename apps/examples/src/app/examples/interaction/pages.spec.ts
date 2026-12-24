// A smoke test for each page of the group: it renders on the server and in the browser and hydrates, without
// writing anything to the console. Against the built packages, as an application.
import { type Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { bootstrapApplication, provideClientHydration, type BootstrapContext } from '@angular/platform-browser';
import { provideServerRendering, renderApplication } from '@angular/platform-server';
import { FlowHarness, provideWireloomTesting } from '@wireloom/core/testing';
import A11y from './a11y/a11y';
import ClickDistance from './click-distance/click-distance';
import ConfirmDelete from './confirm-delete/confirm-delete';
import CustomMiniMapNode from './custom-mini-map-node/custom-mini-map-node';
import DragNDrop from './drag-n-drop/drag-n-drop';
import Figma from './figma/figma';
import Interaction from './interaction/interaction';
import InteractiveMinimap from './interactive-minimap/interactive-minimap';
import Intersection from './intersection/intersection';
import KeysAndCommands from './keys-and-commands/keys-and-commands';
import Lasso from './lasso/lasso';
import TouchDevice from './touch-device/touch-device';

/** Every page, with the number of its nodes and of its edges. */
const pages: [string, Type<unknown>, number, number][] = [
  ['a11y', A11y, 6, 5],
  ['click-distance', ClickDistance, 4, 2],
  ['confirm-delete', ConfirmDelete, 4, 2],
  ['custom-mini-map-node', CustomMiniMapNode, 2, 0],
  ['drag-n-drop', DragNDrop, 1, 0],
  ['figma', Figma, 4, 2],
  ['interaction', Interaction, 4, 2],
  ['interactive-minimap', InteractiveMinimap, 12, 0],
  ['intersection', Intersection, 5, 0],
  ['keys-and-commands', KeysAndCommands, 3, 0],
  ['lasso', Lasso, 5, 0],
  ['touch-device', TouchDevice, 2, 0],
];

let written: unknown[][] = [];

beforeEach(() => {
  written = [];
  for (const method of ['error', 'warn', 'log', 'info'] as const) {
    vi.spyOn(console, method).mockImplementation((...line: unknown[]) => void written.push(line));
  }
});
afterEach(() => {
  vi.restoreAllMocks();
  // What Angular itself says in development mode is not the page's.
  expect(written.filter(([line]) => !/^Angular (is running|hydrated)/.test(String(line)))).toEqual([]);
});

async function open<Page>(page: Type<Page>) {
  TestBed.configureTestingModule({ providers: [provideWireloomTesting()] });
  const fixture = TestBed.createComponent(page);
  const flow = FlowHarness.find(fixture);
  await flow.settle();
  return { element: fixture.nativeElement as HTMLElement, flow };
}

it.each(pages)('%s renders its nodes and edges', async (_, page, nodes, edges) => {
  const { flow } = await open(page);
  expect(flow.nodeIds()).toHaveLength(nodes);
  expect(flow.edgeIds()).toHaveLength(edges);
});

function button(element: HTMLElement, text: string): HTMLButtonElement {
  const found = [...element.querySelectorAll('button')].find((each) => each.textContent.trim() === text);
  if (!found) throw new Error(`no button "${text}"`);
  return found;
}

function check(element: HTMLElement, label: string): void {
  const found = [...element.querySelectorAll('label')].find((each) => each.textContent.trim() === label);
  const box = found?.querySelector('input');
  if (!box) throw new Error(`no switch "${label}"`);
  box.click();
}

it('interaction: nodes are dragged only while the switch is on', async () => {
  const { element, flow } = await open(Interaction);
  const before = flow.node('2').position();
  await flow.node('2').drag({ x: 50, y: 50 });
  expect(flow.node('2').position()).toEqual(before);
  check(element, 'nodesDraggable');
  await flow.settle();
  await flow.node('2').drag({ x: 50, y: 50 });
  expect(flow.node('2').position()).not.toEqual(before);
});

it('click-distance: the slider changes how far a click may move', async () => {
  const { element, flow } = await open(ClickDistance);
  const press = async () => {
    flow.driver.down({ x: 600, y: 400 });
    flow.driver.move({ x: 630, y: 400 });
    flow.driver.up();
    await flow.settle();
  };
  await press();
  expect(element.querySelector('output')?.textContent).toBe('pane clicks: 0');
  const range = element.querySelector('input');
  if (!range) throw new Error('no slider');
  range.value = '60';
  range.dispatchEvent(new Event('input'));
  await flow.settle();
  await press();
  expect(element.querySelector('output')?.textContent).toBe('pane clicks: 1');
});

it('drag-n-drop: a button of the palette adds a node', async () => {
  const { element, flow } = await open(DragNDrop);
  button(element, 'output node').click();
  await flow.settle();
  expect(flow.nodeIds()).toEqual(['1', 'added-1']);
});

it('intersection: what is under the dragged node is highlighted', async () => {
  const { flow } = await open(Intersection);
  await flow.node('3').dragTo(flow.node('2').position());
  expect(flow.node('2').element.classList).toContain('highlight');
  expect(flow.node('4').element.classList).not.toContain('highlight');
});

it('confirm-delete: deletes only what was confirmed', async () => {
  // jsdom has no modal dialogs.
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
    this.open = true;
  };
  const { element, flow } = await open(ConfirmDelete);
  const dialog = element.querySelector('dialog');
  if (!dialog) throw new Error('no dialog');
  for (const [answer, left] of [
    ['keep', 4],
    ['delete', 3],
  ] as const) {
    await flow.node('2').click();
    await flow.press('Backspace');
    expect(dialog.open).toBe(true);
    dialog.open = false;
    dialog.returnValue = answer;
    dialog.dispatchEvent(new Event('close'));
    await flow.settle();
    expect(flow.nodeIds()).toHaveLength(left);
  }
  expect(flow.edgeIds()).toEqual(['e1-3']);
});

it('a11y: the texts are those of the page', async () => {
  const { element } = await open(A11y);
  expect(element.querySelector('[aria-label="Custom Zoom in"]')).not.toBeNull();
  // As upstream: while the keyboard works, the node is described by the 'keyboardDisabled' text.
  expect(element.textContent).toContain('Custom Keyboard Desc.');
  expect(element.textContent).toContain('Custom Edge Desc.');
});

it('a11y: a move with the keyboard is announced in the words of the page', async () => {
  const { element, flow } = await open(A11y);
  await flow.node('4').click();
  // What is announced is the move of the node that has the focus.
  flow.node('4').element.focus();
  await flow.settle();
  await flow.press('ArrowRight');
  expect(element.textContent).toContain('Custom Moved selected node right.');
});

it('custom-mini-map-node: the template draws a circle per node', async () => {
  const { element, flow } = await open(CustomMiniMapNode);
  button(element, 'add node').click();
  await flow.settle();
  expect(element.querySelectorAll('.angular-flow__minimap circle')).toHaveLength(3);
});

it('lasso: selects the nodes the line goes around', async () => {
  const { flow } = await open(Lasso);
  const { x, y } = flow.viewport();
  const zoom = flow.viewport().zoom;
  const boxes = [flow.node('1').bounds(), flow.node('2').bounds()];
  const left = Math.min(...boxes.map((box) => box.x)) - 10;
  const top = Math.min(...boxes.map((box) => box.y)) - 10;
  const right = Math.max(...boxes.map((box) => box.x + box.width)) + 10;
  const bottom = Math.max(...boxes.map((box) => box.y + box.height)) + 10;
  const [first, ...rest] = [
    [left, top],
    [right, top],
    [right, bottom],
    [left, bottom],
  ].map(([px = 0, py = 0]) => ({ x: px * zoom + x, y: py * zoom + y }));
  if (!first) throw new Error('no line');
  flow.driver.down(first);
  for (const point of rest) flow.driver.move(point);
  flow.driver.up();
  await flow.settle();
  expect(
    flow
      .nodes()
      .filter((node) => node.isSelected())
      .map((node) => node.id),
  ).toEqual(['1', '2']);
});

it('keys-and-commands: D marks as done, X deletes and Backspace does not', async () => {
  const { element, flow } = await open(KeysAndCommands);
  await flow.node('plan').click();
  await flow.press('d');
  expect(element.querySelector('output')?.textContent).toBe('1 of 3 done');
  await flow.press('Backspace');
  expect(flow.nodeIds()).toHaveLength(3);
  await flow.press('x');
  expect(flow.nodeIds()).toEqual(['build', 'test']);
});

// Last: it replaces the document of the tests.
it.each(pages)('%s is rendered on the server and hydrates', async (name, page) => {
  // The page is the root of the application, under an element of its own name.
  const selector = `app-${name}`;
  const html = await renderApplication(
    (context: BootstrapContext) =>
      bootstrapApplication(page, { providers: [provideServerRendering(), provideClientHydration()] }, context),
    { document: `<html><head></head><body><${selector}></${selector}></body></html>`, url: '/' },
  );
  const parsed = new DOMParser().parseFromString(html, 'text/html');
  document.body.replaceChildren(...[...parsed.body.childNodes].map((node) => document.importNode(node, true)));
  const elements = () => [...document.querySelectorAll(`${selector}, ${selector} *`)];
  const server = elements();
  expect(document.querySelector('[ngh]')).not.toBeNull();
  const application = await bootstrapApplication(page, { providers: [provideClientHydration()] });
  await application.whenStable();
  expect(server.filter((element) => !element.isConnected)).toEqual([]);
  application.destroy();
  document.body.replaceChildren();
});
