// US-303-02 and US-303-03: the main paths with nothing but the keyboard. Each step asserts what it did, what
// was announced and whether the focus can be seen; no step uses the pointer.
import { expect, test, type Page } from '@playwright/test';
import { MODES, emulate, open, settle } from './flow';
import { focusIsVisible, focused, tabOrder } from './focus';
import { expectFindings, invisibleFocus } from './known-findings';
import { own } from './pages';

interface State {
  nodes: { id: string; x: number; y: number; selected: boolean }[];
  edges: { id: string; selected: boolean }[];
  zoom: number;
}

const ORDER = [
  'edge a-b',
  'edge b-c',
  'node a',
  'node b',
  'node c',
  'Zoom In',
  'Zoom Out',
  'Fit View',
  'Toggle Interactivity',
  'xyflow attribution',
];
/** WebKit keeps the Tab key off links, as Safari does unless the user asks otherwise. */
const orderIn = (browser: string, order: readonly string[]): string[] =>
  order.filter((stop) => browser !== 'webkit' || stop !== 'xyflow attribution');

const state = async (page: Page): Promise<State> =>
  JSON.parse((await page.getByTestId('state').getAttribute('data-state')) ?? '') as State;
const node = async (page: Page, id: string) => (await state(page)).nodes.find((candidate) => candidate.id === id);
const selection = async (page: Page): Promise<string[]> => {
  const { nodes, edges } = await state(page);
  return [...nodes, ...edges].filter(({ selected }) => selected).map(({ id }) => id);
};
const announcement = (page: Page) => page.locator('#angular-flow__aria-live-walk');

/** Presses Tab until `stop` has the focus. */
async function tabTo(page: Page, stop: string, key: 'Tab' | 'Shift+Tab' = 'Tab'): Promise<void> {
  let presses = 0;
  while (presses++ < ORDER.length) {
    await page.keyboard.press(key);
    if ((await focused(page)) === stop) return;
  }
  throw new Error(`The keyboard does not reach ${stop}.`);
}

/** Notes what has the focus when it cannot be seen. */
function observer(page: Page) {
  const unseen: string[] = [];
  return {
    unseen,
    look: async (): Promise<void> => {
      const element = await focused(page);
      const selected = await page.evaluate(() => document.activeElement?.classList.contains('selected') === true);
      if (!(await focusIsVisible(page))) unseen.push(selected ? `selected ${element}` : element);
    },
  };
}

test('the focus order, element by element', async ({ page, browserName }) => {
  await open(page, own.walkthrough);
  // The minimap is not a stop: nothing on it can be operated with a key (G11).
  expect(await tabOrder(page)).toEqual(orderIn(browserName, ORDER));
});

for (const mode of MODES) {
  test.describe(`${mode} mode`, () => {
    test.beforeEach(async ({ page }) => {
      await emulate(page, mode);
      await open(page, own.walkthrough);
    });

    test('reaches a node, selects it, moves it and deletes it', async ({ page, browserName }) => {
      const { unseen, look } = observer(page);
      for (const stop of ['edge a-b', 'edge b-c', 'node a']) {
        await page.keyboard.press('Tab');
        expect(await focused(page)).toBe(stop);
        await look();
      }

      await page.keyboard.press('Enter');
      await expect.poll(() => selection(page)).toEqual(['a']);
      await look();

      const moves = [
        ['ArrowRight', 5, 0, 'right'],
        ['ArrowDown', 5, 5, 'down'],
        ['Shift+ArrowLeft', -15, 5, 'left'],
        ['ArrowUp', -15, 0, 'up'],
      ] as const;
      for (const [key, x, y, direction] of moves) {
        await page.keyboard.press(key);
        await expect(announcement(page)).toHaveText(
          `Moved selected node ${direction}. New position, x: ${String(x)}, y: ${String(y)}`,
        );
        expect(await node(page, 'a')).toMatchObject({ x, y });
        expect(await focused(page)).toBe('node a');
      }
      await look();

      await page.keyboard.press('Backspace');
      await expect.poll(async () => (await state(page)).nodes.map(({ id }) => id)).toEqual(['b', 'c']);
      expect((await state(page)).edges.map(({ id }) => id)).toEqual(['b-c']);
      // G12: the focus is lost with the element that had it.
      expect(await focused(page)).toBe('body');
      expectFindings(unseen, invisibleFocus(mode, 'node', browserName));
    });

    test('reaches an edge, selects it and deletes it', async ({ page, browserName }) => {
      const { unseen, look } = observer(page);
      await page.keyboard.press('Tab');
      expect(await focused(page)).toBe('edge a-b');
      await look();

      await page.keyboard.press('Space');
      await expect.poll(() => selection(page)).toEqual(['a-b']);
      await look();

      await page.keyboard.press('Backspace');
      await expect.poll(async () => (await state(page)).edges.map(({ id }) => id)).toEqual(['b-c']);
      expect((await state(page)).nodes).toHaveLength(3);
      expect(await focused(page)).toBe('body');
      expectFindings(unseen, invisibleFocus(mode, 'edge', browserName));
    });

    test('operates the controls', async ({ page, browserName }) => {
      const { unseen, look } = observer(page);
      await tabTo(page, 'Zoom In');
      await look();
      await page.keyboard.press('Enter');
      await expect.poll(async () => (await state(page)).zoom).toBeCloseTo(1.2);

      await page.keyboard.press('Tab');
      expect(await focused(page)).toBe('Zoom Out');
      await look();
      await page.keyboard.press('Space');
      await expect.poll(async () => (await state(page)).zoom).toBeCloseTo(1);

      await page.keyboard.press('Tab');
      expect(await focused(page)).toBe('Fit View');
      await look();
      await page.keyboard.press('Enter');
      await expect.poll(async () => (await state(page)).zoom).not.toBeCloseTo(1);

      await page.keyboard.press('Tab');
      expect(await focused(page)).toBe('Toggle Interactivity');
      await look();
      await page.keyboard.press('Enter');
      await settle(page);
      // Locked: a node is still reached, and Enter does not select it.
      await tabTo(page, 'node b', 'Shift+Tab');
      await look();
      await page.keyboard.press('Enter');
      await settle(page);
      expect(await selection(page)).toEqual([]);
      await tabTo(page, 'Toggle Interactivity');
      await page.keyboard.press('Enter');
      await tabTo(page, 'node b', 'Shift+Tab');
      await page.keyboard.press('Enter');
      await expect.poll(() => selection(page)).toEqual(['b']);
      expectFindings(unseen, invisibleFocus(mode, 'controls', browserName));
    });
  });
}

// The toolbar is rendered outside of the viewport, so its button comes after every node and not after its own (G16).
test('the focus order of the additional components, element by element', async ({ page, browserName }) => {
  await open(page, own.components);
  const controls = ['Zoom In', 'Zoom Out', 'Fit View', 'Toggle Interactivity'];
  expect(await tabOrder(page)).toEqual(
    orderIn(browserName, [
      ...['edge a-b', 'edge b-c', 'node a', 'node b', 'node c', 'Copy'],
      // The button that deletes is disabled, because nothing is selected.
      ...controls,
      'Help',
      ...controls,
      'xyflow attribution',
    ]),
  );
});
