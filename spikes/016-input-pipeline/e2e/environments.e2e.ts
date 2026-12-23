/** The environments, the touch behaviour, key scope and listener budget of US-016-01 to -03. */
import { expect, test, type CDPSession, type Locator, type Page } from '@playwright/test';
import { getTransform } from './utils';

const node = (page: Page | Locator, id: string) => page.locator(`.angular-flow__node[data-id="${id}"]`);
const at = (locator: Locator) => locator.evaluate((el) => (el as HTMLElement).style.transform);
const centre = async (locator: Locator) => {
  const box = (await locator.boundingBox())!;
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
};

async function drag(page: Page, locator: Locator, dx: number, dy: number) {
  const { x, y } = await centre(locator);
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + dx, y + dy, { steps: 5 });
  await page.mouse.up();
}

/** Drags node `a`, pans from an empty spot and connects, inside whatever scope is given. */
async function exercise(page: Page, scope: Page | Locator, offset = { x: 0, y: 0 }) {
  await drag(page, node(scope, 'a'), 40, 30);
  await expect(node(scope, 'a')).toHaveCSS('transform', 'matrix(1, 0, 0, 1, 140, 110)');
  const source = await centre(scope.locator('[data-nodeid="a"].source'));
  const to = await centre(scope.locator('[data-nodeid="b"].target'));
  await page.mouse.move(source.x, source.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 5 });
  await page.mouse.up();
  await expect(scope.locator('[data-id="xy-edge__a-b"]')).toBeAttached();
  const viewport = scope.locator('.angular-flow__viewport');
  await page.mouse.move(offset.x + 500, offset.y + 400);
  await page.mouse.down();
  await page.mouse.move(offset.x + 530, offset.y + 420);
  await page.mouse.up();
  await expect.poll(() => at(viewport)).toBe('translate(30px, 20px) scale(1)');
}

test.describe('environments', () => {
  test('shadow DOM', async ({ page }) => {
    await page.goto('/env/shadow');
    await exercise(page, page);
  });

  test('inside an iframe', async ({ page }) => {
    await page.goto('/env/iframe');
    await exercise(page, page.frameLocator('iframe').locator('af-app'));
  });

  test('nested flows: the inner flow takes the pointer, the outer one only outside it', async ({ page }) => {
    await page.goto('/env/nested');
    const host = node(page, 'host');
    const inner = page.locator('#inner');
    const outerViewport = page.locator('.angular-flow__viewport').first();
    const before = await at(host);
    const outer = await at(outerViewport);
    await drag(page, node(inner, 'a'), 20, 10);
    await expect(node(inner, 'a')).toHaveCSS('transform', 'matrix(1, 0, 0, 1, 120, 90)');
    const box = (await inner.boundingBox())!;
    await page.mouse.move(box.x + 300, box.y + 180);
    await page.mouse.down();
    await page.mouse.move(box.x + 320, box.y + 190);
    await page.mouse.up();
    expect(await at(host)).toBe(before);
    expect(await at(outerViewport)).toBe(outer);
    // Below the inner flow the drag belongs to the outer node.
    await page.mouse.move(box.x + 200, box.y + 230);
    await page.mouse.down();
    await page.mouse.move(box.x + 230, box.y + 230, { steps: 3 });
    await page.mouse.up();
    await expect.poll(() => at(host)).not.toBe(before);
  });

  test('under a scaled ancestor the node follows the pointer', async ({ page }) => {
    await page.goto('/env/transform');
    await drag(page, node(page, 'a'), 50, 25);
    // 50 client pixels are 100 flow pixels at half scale.
    await expect(node(page, 'a')).toHaveCSS('transform', 'matrix(1, 0, 0, 1, 200, 130)');
  });

  test('the pointer leaves the window during a drag', async ({ page }) => {
    await page.goto('/env/plain');
    const start = await centre(node(page, 'b'));
    await page.mouse.move(start.x, start.y);
    await page.mouse.down();
    await page.mouse.move(start.x + 20, start.y);
    await page.mouse.move(-60, start.y, { steps: 3 });
    await expect.poll(async () => (await node(page, 'b').boundingBox())!.x).toBeLessThan(0);
    await page.mouse.up();
    const released = await at(node(page, 'b'));
    await page.mouse.move(300, 300);
    expect(await at(node(page, 'b'))).toBe(released);
  });

  test('a flick that leaves the flow before the threshold is not lost', async ({ page }) => {
    await page.goto('/env/nested');
    const inner = page.locator('#inner');
    const box = (await inner.boundingBox())!;
    const viewport = inner.locator('.angular-flow__viewport');
    await page.mouse.move(box.x + 300, box.y + box.height - 3);
    await page.mouse.down();
    await page.mouse.move(box.x + 300, box.y + box.height + 40);
    await page.mouse.move(box.x + 300, box.y + box.height + 60);
    await page.mouse.up();
    await expect.poll(() => at(viewport)).not.toBe('translate(0px, 0px) scale(1)');
  });

  test('the flow is removed in the middle of a gesture', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto('/env/plain');
    const start = await centre(node(page, 'b'));
    await page.mouse.move(start.x, start.y);
    await page.mouse.down();
    await page.mouse.move(1270, start.y, { steps: 3 });
    await page.evaluate(() => (window as unknown as { removeFlows(): void }).removeFlows());
    await expect(page.locator('af-flow')).toHaveCount(0);
    await page.mouse.move(400, 400);
    await page.mouse.up();
    expect(errors).toEqual([]);
  });

  test('an input inside a node: drag, nodrag, click and typing', async ({ page }) => {
    const events: string[] = [];
    page.on('console', (message) => events.push(message.text()));
    await page.goto('/env/inputs');
    const a = node(page, 'a');
    const before = await at(a);
    await drag(page, page.getByLabel('stays'), 40, 40);
    expect(await at(a)).toBe(before);
    // A click keeps focus and the native click, although the node claimed the pointer.
    await page.getByLabel('drags').click();
    await expect(page.getByLabel('drags')).toBeFocused();
    await page.keyboard.type('x');
    await page.keyboard.press('Backspace');
    await expect(a).toBeAttached();
    await page.getByRole('button', { name: 'ok' }).click();
    await expect.poll(() => events).toContain('button-click');
    // The click that follows a drag of the button is swallowed.
    events.length = 0;
    await drag(page, page.getByRole('button', { name: 'ok' }), 5, 5);
    await expect.poll(() => at(a)).not.toBe(before);
    expect(events).not.toContain('button-click');
    await drag(page, page.getByLabel('drags'), 40, 40);
    expect(await at(a)).not.toBe(before);
  });

  test('right button: a still click opens the pane menu, a pan does not', async ({ page }) => {
    const events: string[] = [];
    page.on('console', (message) => events.push(message.text()));
    await page.goto('/tests/generic/pane/non-defaults');
    await page.evaluate(() => {
      document.addEventListener('contextmenu', (e) => console.log(`native ${e.defaultPrevented ? 'prevented' : 'open'}`));
    });
    await page.mouse.click(800, 500, { button: 'right' });
    await expect.poll(() => events).toEqual(expect.arrayContaining(['pane-context-menu', 'native prevented']));
    events.length = 0;
    await page.mouse.move(800, 500);
    await page.mouse.down({ button: 'right' });
    await page.mouse.move(850, 520, { steps: 3 });
    await page.mouse.up({ button: 'right' });
    expect(events).not.toContain('pane-context-menu');
  });
});

test.describe('touch and pen', () => {
  test.use({ hasTouch: true });
  test.skip(({ browserName }) => browserName !== 'chromium', 'touch is dispatched through CDP');

  const touch = (cdp: CDPSession, type: string, ...points: [number, number, number][]) =>
    cdp.send('Input.dispatchTouchEvent', {
      type: type as 'touchStart',
      touchPoints: points.map(([x, y, id]) => ({ x, y, id })),
    });

  async function record(page: Page) {
    await page.evaluate(() => {
      const log = ((window as unknown as { log: string[] }).log = [] as string[]);
      const flow = document.querySelector('af-flow')!;
      for (const type of ['pointerdown', 'pointerup', 'pointercancel']) {
        flow.addEventListener(type, (e) => log.push(`${type}:${(e as PointerEvent).pointerType}`));
      }
    });
    return () => page.evaluate(() => (window as unknown as { log: string[] }).log);
  }

  test('a one-finger drag that becomes a pinch', async ({ page, context }) => {
    await page.goto('/env/plain');
    const log = await record(page);
    const cdp = await context.newCDPSession(page);
    await touch(cdp, 'touchStart', [500, 400, 1]);
    await touch(cdp, 'touchMove', [520, 400, 1]);
    await touch(cdp, 'touchStart', [520, 400, 1], [620, 400, 2]);
    await touch(cdp, 'touchMove', [470, 400, 1], [670, 400, 2]);
    await expect
      .poll(async () => (await getTransform(page.locator('.angular-flow__viewport'))).scale)
      .toBeGreaterThan(1.5);
    await touch(cdp, 'touchEnd');
    expect(await log()).not.toContain('pointercancel:touch');
  });

  test('without touch-action the browser takes the gesture and sends pointercancel', async ({ page, context }) => {
    await page.goto('/env/plain');
    // A page that can scroll, and a flow that allows the browser to do it.
    await page.addStyleTag({
      content: 'html, body, af-app { overflow: auto !important } af-flow { touch-action: auto !important } body::after { content: ""; display: block; height: 3000px }',
    });
    const log = await record(page);
    const cdp = await context.newCDPSession(page);
    const start = await centre(node(page, 'b'));
    await touch(cdp, 'touchStart', [start.x, start.y, 1]);
    for (let step = 1; step <= 8; step++) await touch(cdp, 'touchMove', [start.x, start.y - step * 25, 1]);
    await touch(cdp, 'touchEnd');
    await expect.poll(log).toContain('pointercancel:touch');
  });

  test('a pen drags like a mouse', async ({ page, context }) => {
    await page.goto('/env/plain');
    const log = await record(page);
    const cdp = await context.newCDPSession(page);
    const start = await centre(node(page, 'b'));
    const before = await at(node(page, 'b'));
    const pen = (type: 'mousePressed' | 'mouseMoved' | 'mouseReleased', x: number, y: number) =>
      cdp.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, pointerType: 'pen', clickCount: 1 });
    await pen('mousePressed', start.x, start.y);
    await pen('mouseMoved', start.x + 30, start.y + 30);
    await pen('mouseReleased', start.x + 30, start.y + 30);
    await expect.poll(() => at(node(page, 'b'))).not.toBe(before);
    expect(await log()).toContain('pointerdown:pen');
  });
});

test.describe('keys', () => {
  for (const [scope, removed] of [
    ['document', 2],
    ['element', 1],
  ] as const) {
    test(`two flows, ${scope} scope: one Delete press removes from ${removed}`, async ({ page }) => {
      await page.goto(`/env/two-flows?scope=${scope}`);
      const flows = page.locator('af-flow');
      for (const i of [0, 1]) await node(flows.nth(i), 'b').click();
      await page.keyboard.press('Backspace');
      await expect(page.locator('.angular-flow__node[data-id="b"]')).toHaveCount(2 - removed);
    });
  }

  test('document scope reacts while the focus is outside the flow', async ({ page }) => {
    await page.goto('/env/plain');
    await node(page, 'b').click();
    await page.evaluate(() => (document.activeElement as HTMLElement).blur());
    await page.keyboard.press('Backspace');
    await expect(node(page, 'b')).toHaveCount(0);
  });
});

test.describe('gestures registered with providers only', () => {
  test('a third-party lasso and a replaced pane pan', async ({ page }) => {
    await page.goto('/env/third-party');
    const a = (await node(page, 'a').boundingBox())!;
    await page.keyboard.down('Alt');
    await page.mouse.move(a.x - 30, a.y - 30);
    await page.mouse.down();
    for (const [x, y] of [[a.width + 30, -30], [a.width + 30, a.height + 30], [-30, a.height + 30]] as const) {
      await page.mouse.move(a.x + x, a.y + y, { steps: 3 });
    }
    await page.mouse.up();
    await page.keyboard.up('Alt');
    await expect(node(page, 'a')).toHaveClass(/selected/);
    await expect(node(page, 'b')).not.toHaveClass(/selected/);
    await page.mouse.move(600, 500);
    await page.mouse.down();
    await page.mouse.move(660, 560, { steps: 3 });
    await page.mouse.up();
    await expect.poll(() => at(page.locator('.angular-flow__viewport'))).toMatch(/^translate\(60px(, 0px)?\) scale\(1\)$/);
  });
});

test.describe('listener budget', () => {
  const PATTERN = /^(pointer|mouse|touch|wheel|gotpointer|lostpointer|click|dblclick|contextmenu)/;

  async function count(page: Page, path: string) {
    await page.addInitScript(() => {
      const added = ((window as unknown as { added: [string, string][] }).added = [] as [string, string][]);
      const native = EventTarget.prototype.addEventListener;
      EventTarget.prototype.addEventListener = function (type, listener, options) {
        added.push([this === window ? 'window' : this === document ? 'document' : 'element', type]);
        native.call(this, type, listener, options);
      };
    });
    await page.goto(path);
    await page.locator('.angular-flow__node').first().waitFor({ state: 'attached' });
    await page.mouse.move(5, 5);
    const added = await page.evaluate(() => (window as unknown as { added: [string, string][] }).added);
    return added.filter(([, type]) => PATTERN.test(type));
  }

  test('nothing on document or window, and the same number for 3 and 300 nodes', async ({ page }) => {
    const few = await count(page, '/bench?n=3');
    const lots = await count(page, '/bench?n=300');
    expect(lots.filter(([where]) => where !== 'element')).toEqual([]);
    expect(lots.length).toBe(few.length);
    expect(lots.length).toBeGreaterThan(5);
  });
});
