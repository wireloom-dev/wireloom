import { expect, test as base, type Locator, type Page } from '@playwright/test';

/** A page of the group `declarative`, seen as somebody at the screen sees it. */
export class DeclarativePage {
  constructor(readonly page: Page) {}

  /** Opens an example and waits until its nodes are measured and shown. */
  async open(name: string): Promise<void> {
    await this.page.goto(`/examples/declarative-${name}`);
    await expect(this.nodes().first()).toBeVisible();
    // The view is fitted after the first measurement.
    await this.settled(this.nodes().first());
  }

  nodes(): Locator {
    return this.page.locator('.wl-node');
  }

  node(text: string | RegExp): Locator {
    return this.nodes().filter({ hasText: text });
  }

  edges(): Locator {
    return this.page.locator('.wl-edge');
  }

  handle(node: Locator, position: string): Locator {
    return node.locator(`.wl-handle[position=${position}]`);
  }

  /** Waits until an element stays where it is for two frames. */
  async settled(element: Locator): Promise<void> {
    await expect
      .poll(() =>
        element.evaluate(async (target) => {
          const place = (): string => JSON.stringify(target.getBoundingClientRect());
          const before = place();
          await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
          return place() === before;
        }),
      )
      .toBe(true);
  }

  async center(element: Locator): Promise<{ x: number; y: number }> {
    const box = await element.boundingBox();
    if (!box) throw new Error('The element is not on the page.');
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  }

  /** Presses in the middle of an element, or at a place, moves in steps and lets go. */
  async drag(from: Locator | { x: number; y: number }, to: Locator | { x: number; y: number }): Promise<void> {
    const start = 'x' in from ? from : await this.center(from);
    const end = 'x' in to ? to : await this.center(to);
    await this.page.mouse.move(start.x, start.y);
    await this.page.mouse.down();
    await this.page.mouse.move(end.x, end.y, { steps: 8 });
    await this.page.mouse.up();
  }

  async dragBy(element: Locator, x: number, y: number): Promise<void> {
    const start = await this.center(element);
    await this.drag(start, { x: start.x + x, y: start.y + y });
  }

  /** Both ends of an edge are at the given handles, whatever it is drawn like. */
  async expectBetween(edge: Locator, from: Locator, to: Locator): Promise<void> {
    await expect
      .poll(async () => {
        const [start, end] = await edge
          .locator('path')
          .first()
          .evaluate((path: SVGPathElement) => {
            const matrix = path.getScreenCTM();
            return [0, path.getTotalLength()].map((at) => {
              const { x, y } = path.getPointAtLength(at).matrixTransform(matrix ?? undefined);
              return { x, y };
            });
          });
        const near = async (point: { x: number; y: number } | undefined, handle: Locator): Promise<boolean> => {
          const box = await handle.boundingBox();
          // On the border of the handle, or in it.
          return (
            !!box &&
            !!point &&
            point.x >= box.x - 1 &&
            point.x <= box.x + box.width + 1 &&
            point.y >= box.y - 1 &&
            point.y <= box.y + box.height + 1
          );
        };
        return [await near(start, from), await near(end, to)];
      })
      .toEqual([true, true]);
  }
}

/** A test with a page of the group. It fails when the page has written an error or a warning. */
export const test = base.extend<{ flow: DeclarativePage; expected: RegExp[] }>({
  // Problems a test provokes.
  expected: [[], { option: true }],
  flow: async ({ page, expected }, use) => {
    const output: string[] = [];
    page.on('console', (message) => {
      if (['error', 'warning'].includes(message.type())) output.push(message.text());
    });
    page.on('pageerror', (error) => output.push(error.message));
    await use(new DeclarativePage(page));
    expect(output.filter((text) => !expected.some((pattern) => pattern.test(text)))).toEqual([]);
  },
});
export { expect };
