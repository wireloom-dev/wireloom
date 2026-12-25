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

const chain = (page: CanvasPage) => {
  page.nodes.set([0, 1, 2, 3].map((index) => node(`n${String(index)}`, 20 + 130 * index, 40 + 80 * index)));
  page.edges.set(
    [0, 1, 2].map((index) => ({
      id: `e${String(index)}`,
      source: `n${String(index)}`,
      target: `n${String(index + 1)}`,
    })),
  );
};

async function open(prepare: (page: CanvasPage) => void = chain, options = {}) {
  await browser.viewport(640, 440);
  const opened = await openPage(
    (page) => {
      chain(page);
      prepare(page);
    },
    provideCanvasEdgeLayer(options),
    Look,
  );
  const { root, page, fixture } = opened;
  return {
    ...opened,
    stop: () => root.querySelector<HTMLElement>('[aria-describedby$="-stop"]'),
    press: async (...keys: string[]) => {
      for (const key of keys) {
        await userEvent.keyboard(`{${key}}`);
        await fixture.whenStable();
      }
    },
    /** The name of what has the focus. */
    focused: () => document.activeElement?.getAttribute('aria-label') ?? document.activeElement?.nodeName,
    selected: () => page.edges().flatMap(({ id, selected }) => (selected ? [id] : [])),
  };
}

const edge = (index: number) => `Edge from n${String(index)} to n${String(index + 1)}`;

it('has one tab stop with the number of edges, in front of the nodes', async () => {
  const { stop, focused, press, root } = await open();
  await userEvent.tab();
  expect(document.activeElement).toBe(stop());
  expect(focused()).toBe('3 edges');
  // Written with the next render.
  await expect.poll(() => stop()?.style.opacity).toBe('1');
  const description = document.getElementById(stop()?.getAttribute('aria-describedby') ?? '');
  expect(description?.textContent).toContain('arrow keys');
  await press('Tab');
  expect(document.activeElement).toBe(root.querySelector('.angular-flow__node'));
  expect(stop()?.style.opacity).toBe('0');
});

it('goes through the edges with the arrow keys, home and end', async () => {
  const { stop, focused, press, root } = await open();
  stop()?.focus();
  await press('ArrowRight');
  expect(focused()).toBe(edge(0));
  await press('ArrowDown', 'ArrowRight');
  expect(focused()).toBe(edge(2));
  // There is none behind the last one.
  await press('ArrowRight');
  expect(focused()).toBe(edge(2));
  await press('ArrowLeft');
  expect(focused()).toBe(edge(1));
  const outline = root.querySelector('[aria-roledescription="edge"] path:nth-of-type(2)');
  expect(outline && getComputedStyle(outline).strokeWidth).toBe('3px');
  await press('Home', 'ArrowUp');
  expect(focused()).toBe(edge(0));
  await press('End');
  expect(focused()).toBe(edge(2));
  await press('Escape');
  expect(document.activeElement).toBe(stop());
  // Back to where it was.
  await press('ArrowRight');
  expect(focused()).toBe(edge(2));
  await press('Escape', 'ArrowLeft');
  expect(focused()).toBe(edge(2));
  expect(root.querySelectorAll('[aria-roledescription="edge"]')).toHaveLength(1);
});

it.each([false, true])('selects with enter, deselects with escape and deletes, raised: %s', async (raises) => {
  const { page, stop, focused, press, selected, svgIds } = await open(({ raises: raised }) => {
    raised.set(raises);
  });
  stop()?.focus();
  await press('ArrowRight', 'Enter');
  expect(selected()).toEqual(['e0']);
  // A raised edge is SVG while it is selected, and the focus is on that.
  expect(svgIds()).toEqual(raises ? ['e0'] : []);
  expect(focused()).toBe(edge(0));
  await press('ArrowRight');
  expect(focused()).toBe(edge(1));
  await press(' ');
  expect(selected()).toEqual(['e1']);
  await press('Escape');
  expect(selected()).toEqual([]);
  expect(document.activeElement).toBe(stop());
  await press('ArrowRight', 'Enter', 'Backspace');
  expect(page.edges().map(({ id }) => id)).toEqual(['e0', 'e2']);
  expect(document.activeElement).toBe(stop());
  expect(focused()).toBe('2 edges');
});

it('brings an edge into view that is outside of it', async () => {
  const { page, stop, press } = await open((view) => {
    view.viewport.set({ x: 0, y: 0, zoom: 2 });
  });
  stop()?.focus();
  await press('ArrowRight');
  expect(page.viewport()).toEqual({ x: 0, y: 0, zoom: 2 });
  await press('End');
  const { x, y, zoom } = page.viewport();
  expect(zoom).toBe(2);
  expect([x, y]).toEqual([300 - 2 * 395, 200 - 2 * 260]);
});

it('leaves out what cannot have the focus, and has no tab stop without an edge for it', async () => {
  const { page, fixture, stop, focused, press } = await open((view) => {
    view.edges.update((edges) => edges.map((one, index): Edge => ({ ...one, focusable: index !== 1 })));
  });
  stop()?.focus();
  expect(focused()).toBe('2 edges');
  await press('ArrowRight', 'ArrowRight');
  expect(focused()).toBe(edge(2));
  page.silent.set(true);
  await fixture.whenStable();
  expect(stop()).toBeNull();
  page.silent.set(false);
  page.edges.set([]);
  await fixture.whenStable();
  expect(stop()).toBeNull();
});

it('says what the application wants', async () => {
  const messages = { edges: (count: number) => `${String(count)} Kanten`, instructions: 'Pfeiltasten' };
  const { page, fixture, stop, focused, press } = await open(chain, { messages });
  stop()?.focus();
  expect(focused()).toBe('3 Kanten');
  expect(document.getElementById(stop()?.getAttribute('aria-describedby') ?? '')?.textContent).toBe('Pfeiltasten');
  page.edges.update((edges) => edges.map((one): Edge => ({ ...one, ariaLabel: 'to the bank', ariaRole: 'img' })));
  await fixture.whenStable();
  await press('ArrowRight');
  expect(focused()).toBe('to the bank');
  expect(document.activeElement?.getAttribute('role')).toBe('img');
});
