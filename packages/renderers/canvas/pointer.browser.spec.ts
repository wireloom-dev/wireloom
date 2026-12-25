import { Component, ViewEncapsulation } from '@angular/core';
import type { Edge } from '@wireloom/core';
import { page as browser, userEvent } from 'vitest/browser';
import { node, openPage, type CanvasPage } from './canvas-page.test-d';
import { provideCanvasEdgeLayer } from './public-api';

/** The look of the page. A file that is no spec may not have styles. */
@Component({
  selector: 'app-look',
  template: '',
  styleUrl: '../../core/styles/style.css',
  encapsulation: ViewEncapsulation.None,
})
class Look {}

/** Two lines that cross in the middle, at 300, 200, and the nodes at their ends. */
const crossing = (page: CanvasPage, look: Partial<Edge> = {}) => {
  page.nodes.set([node('a', 20, 40), node('b', 480, 320), node('c', 480, 40), node('d', 20, 320)]);
  page.edges.set([
    { id: 'ab', type: 'straight', source: 'a', target: 'b', ...look },
    { id: 'cd', type: 'straight', source: 'c', target: 'd', ...look },
  ]);
};

async function open(prepare: (page: CanvasPage) => void = crossing, options = {}) {
  await browser.viewport(640, 440);
  const opened = await openPage(prepare, provideCanvasEdgeLayer(options), Look);
  const { flow, fixture, page, root } = opened;
  const pane = root.querySelector('.angular-flow__pane');
  if (!pane) throw new Error('No pane.');
  const settle = () => fixture.whenStable();
  return {
    ...opened,
    settle,
    move: async (x: number, y: number) => {
      await userEvent.hover(pane, { position: { x, y }, force: true });
      await settle();
    },
    click: async (x: number, y: number, more: object = {}) => {
      await userEvent.click(pane, { position: { x, y }, force: true, ...more });
      await settle();
    },
    selected: () => page.edges().flatMap(({ id, selected }) => (selected ? [id] : [])),
    /** The element under a point. */
    at: (x: number, y: number) => document.elementFromPoint(x, y)?.closest('[aria-roledescription="edge"]'),
    events: () => {
      const log: string[] = [];
      for (const name of [
        'edgeClick',
        'edgeDoubleClick',
        'edgeContextMenu',
        'edgeMouseEnter',
        'edgeMouseLeave',
      ] as const)
        flow.runtime.events.on(name, ({ edge }) => log.push(`${name} ${edge.id}`));
      flow.runtime.events.on('paneClick', () => log.push('paneClick'));
      return log;
    },
  };
}

it('selects the edge that is clicked, and the topmost one where two cross', async () => {
  const { click, selected, svgIds, events } = await open();
  expect(svgIds()).toEqual([]);
  const log = events();
  await click(160, 122);
  expect(selected()).toEqual(['ab']);
  await click(300, 200);
  expect(selected()).toEqual(['cd']);
  await click(300, 60);
  expect(selected()).toEqual([]);
  expect(log.filter((entry) => entry.includes('lick'))).toEqual(['edgeClick ab', 'edgeClick cd', 'paneClick']);
});

it('gives the edge under the pointer an element, and takes it away again', async () => {
  const { move, at, events, root } = await open();
  const log = events();
  const elements = () => root.querySelectorAll('[aria-roledescription="edge"]').length;
  expect(elements()).toBe(0);
  await move(160, 122);
  expect(at(160, 122)?.getAttribute('aria-label')).toBe('Edge from a to b');
  await move(161, 122);
  await move(440, 122);
  expect(at(440, 122)?.getAttribute('aria-label')).toBe('Edge from c to d');
  expect(elements()).toBe(1);
  await move(439, 122);
  await move(300, 60);
  expect(elements()).toBe(0);
  expect(log).toEqual(['edgeMouseEnter ab', 'edgeMouseLeave ab', 'edgeMouseEnter cd', 'edgeMouseLeave cd']);
});

it('has the double click and the context menu of an edge', async () => {
  const { move, root, events, settle } = await open();
  const log = events();
  await move(160, 122);
  const pane = root.querySelector('.angular-flow__pane');
  if (!pane) return;
  await userEvent.dblClick(pane, { position: { x: 160, y: 122 }, force: true });
  await userEvent.click(pane, { position: { x: 160, y: 122 }, force: true, button: 'right' });
  await settle();
  expect(log).toEqual([
    'edgeMouseEnter ab',
    'edgeClick ab',
    'edgeClick ab',
    'edgeDoubleClick ab',
    'edgeContextMenu ab',
  ]);
});

it('selects a raised edge again, whose element is SVG while it is selected', async () => {
  const { click, selected, svgIds } = await open((page) => {
    crossing(page);
    page.raises.set(true);
  });
  await click(160, 122);
  expect(selected()).toEqual(['ab']);
  expect(svgIds()).toEqual(['ab']);
  expect(document.activeElement?.getAttribute('data-id')).toBe('ab');
  await click(440, 122);
  expect(svgIds()).toEqual(['cd']);
  expect(document.activeElement?.getAttribute('data-id')).toBe('cd');
});

it('reacts as far from the line as the edge says, and on its label', async () => {
  const { flow, click, selected } = await open((page) => {
    crossing(page, { label: 'a long label in the middle' });
    page.edges.update(([ab, cd]) => [{ ...ab, interactionWidth: 60 } as Edge, { ...cd, interactionWidth: 4 } as Edge]);
  });
  await click(160, 145);
  expect(selected()).toEqual(['ab']);
  await click(440, 135);
  expect(selected()).toEqual([]);
  // Far from both lines, inside the background of the label of the upper one.
  flow.runtime.edges.updateEdge('ab', { interactionWidth: 0 });
  await flow.settle();
  await click(352, 205);
  expect(selected()).toEqual(['cd']);
});

it('reacts to an area that is widened later, while the edge stays where it is', async () => {
  const { flow, click, selected } = await open((page) => {
    crossing(page, { interactionWidth: 4 });
  });
  await click(160, 145);
  expect(selected()).toEqual([]);
  flow.runtime.edges.updateEdge('ab', { interactionWidth: 60 });
  await flow.settle();
  await click(160, 145);
  expect(selected()).toEqual(['ab']);
});

describe('a finger, which does not hover', () => {
  const touch = (type: string, x: number, y: number, more: object = {}) =>
    document.elementFromPoint(x, y)?.dispatchEvent(
      new PointerEvent(type, {
        clientX: x,
        clientY: y,
        buttons: type === 'pointerup' ? 0 : 1,
        isPrimary: true,
        pointerId: 7,
        pointerType: 'touch',
        bubbles: true,
        cancelable: true,
        composed: true,
        ...more,
      }),
    );

  it('selects the edge it taps, and none when it leaves it, and never moves the viewport', async () => {
    const { page, settle, selected, events } = await open();
    const log = events();
    touch('pointerdown', 160, 122);
    touch('pointerup', 160, 122);
    await settle();
    expect(selected()).toEqual(['ab']);
    expect(document.activeElement?.getAttribute('aria-label')).toBe('Edge from a to b');
    touch('pointerdown', 440, 122);
    touch('pointermove', 440, 60);
    touch('pointerup', 440, 60);
    await settle();
    expect(selected()).toEqual(['ab']);
    expect(page.viewport()).toEqual({ x: 0, y: 0, zoom: 1 });
    expect(log.filter((entry) => entry.startsWith('edgeClick'))).toEqual(['edgeClick ab']);
  });

  it('does not select what cannot be selected or focused, and still tells of the click', async () => {
    const { page, settle, selected, events } = await open((view) => {
      crossing(view, { focusable: false });
      view.selectable.set(false);
    });
    const log = events();
    touch('pointerdown', 160, 122);
    touch('pointerup', 160, 122);
    await settle();
    expect(selected()).toEqual([]);
    expect(log).toContain('edgeClick ab');
    expect(document.activeElement).toBe(document.body);
    // It may go while it is pressed.
    touch('pointerdown', 440, 122);
    page.edges.set([]);
    await settle();
    touch('pointerup', 440, 122);
    await settle();
    expect(log.filter((entry) => entry.startsWith('edgeClick'))).toHaveLength(1);
  });

  it('gives the edge up for a second finger', async () => {
    const { settle, selected } = await open();
    touch('pointerdown', 160, 122);
    touch('pointerdown', 300, 60, { pointerId: 8, isPrimary: false });
    touch('pointermove', 320, 40, { pointerId: 8, isPrimary: false });
    touch('pointerup', 320, 40, { pointerId: 8, isPrimary: false });
    touch('pointerup', 160, 122);
    await settle();
    expect(selected()).toEqual([]);
  });
});

it('adds to the selection with the key for it, and still clicks with the other', async () => {
  const { click, selected, settle, events } = await open();
  await click(160, 122);
  // Playwright's WebKit says that it runs on a Mac, on every system.
  const key = navigator.userAgent.includes('Mac') ? 'Meta' : 'Control';
  await userEvent.keyboard(`{${key}>}`);
  await settle();
  await click(440, 122);
  await userEvent.keyboard(`{/${key}}`);
  expect(selected()).toEqual(['ab', 'cd']);
  await click(300, 60);
  expect(selected()).toEqual([]);

  const log = events();
  await userEvent.keyboard('{Shift>}');
  await settle();
  await click(160, 122);
  await userEvent.keyboard('{/Shift}');
  // Without a movement there is no rectangle, so it is a click, as on an edge in SVG and upstream.
  expect(log.filter((entry) => entry.includes('lick'))).toEqual(['edgeClick ab']);
  expect(selected()).toEqual(['ab']);
});

describe('a press with the selection key', () => {
  /** What the browser dispatches for a mouse, all of it before the next frame. */
  const mouse = (type: string, x: number, y: number) => {
    const init = { clientX: x, clientY: y, bubbles: true, cancelable: true, composed: true, shiftKey: true, detail: 1 };
    const buttons = type === 'pointerdown' ? 1 : 0;
    document
      .elementFromPoint(x, y)
      ?.dispatchEvent(
        type === 'click'
          ? new MouseEvent(type, init)
          : new PointerEvent(type, { ...init, buttons, pointerId: 1, pointerType: 'mouse', isPrimary: true }),
      );
  };

  it.each([
    ['after the edge has got its element', true],
    ['in the frame the pointer arrives in', false],
  ])('is a click of the edge %s', async (_, waits) => {
    const { settle, selected, events } = await open();
    const log = events();
    await userEvent.keyboard('{Shift>}');
    await settle();
    mouse('pointermove', 160, 122);
    if (waits) await settle();
    for (const type of ['pointerdown', 'pointerup', 'click']) mouse(type, 160, 122);
    await settle();
    await userEvent.keyboard('{/Shift}');
    expect(log.filter((entry) => entry.includes('lick'))).toEqual(['edgeClick ab']);
    expect(selected()).toEqual(['ab']);
  });

  it('draws a rectangle when it moves', async () => {
    const { flow, root, selected, events } = await open();
    const log = events();
    let started = 0;
    flow.runtime.events.on('selectionStart', () => started++);
    const pane = root.querySelector('.angular-flow__pane');
    if (!pane) throw new Error('No pane.');
    await userEvent.keyboard('{Shift>}');
    await userEvent.dragAndDrop(pane, pane, {
      sourcePosition: { x: 160, y: 122 },
      targetPosition: { x: 240, y: 60 },
      force: true,
    });
    await userEvent.keyboard('{/Shift}');
    expect(started).toBe(1);
    expect(log.filter((entry) => entry.includes('lick'))).toEqual([]);
    expect(selected()).toEqual([]);
  });
});

it('has no element for an edge that goes while the pointer is on it', async () => {
  const { move, page, root, settle } = await open();
  await move(160, 122);
  page.edges.set([]);
  await settle();
  expect(root.querySelector('[aria-roledescription="edge"]')).toBeNull();
  page.edges.set([{ id: 'ab', type: 'straight', source: 'a', target: 'b' }]);
  await settle();
  await move(161, 122);
  expect(root.querySelector('[aria-roledescription="edge"]')).not.toBeNull();
});

it('offers only the end that may be moved', async () => {
  const { move, root } = await open((page) => {
    crossing(page, { reconnectable: 'source' });
  });
  await move(160, 122);
  expect(root.querySelectorAll('circle[wlReconnectAnchor]')).toHaveLength(1);
});

it('finds no edge below a node that is drawn as a rectangle', async () => {
  const { flow, move, at } = await open(
    (page) => {
      crossing(page);
      page.nodes.update((nodes) => [...nodes, node('over', 260, 180)]);
    },
    { levelOfDetail: { below: 1.5 } },
  );
  await flow.settle();
  await move(160, 122);
  expect(at(160, 122)).toBeDefined();
  await move(300, 200);
  expect(at(300, 200)).toBeNull();
});
