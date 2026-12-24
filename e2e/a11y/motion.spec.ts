// US-303-03: what still moves when the user asks for reduced motion.
import { expect, test, type Page } from '@playwright/test';
import { open } from './flow';
import { MOTION, expectFindings } from './known-findings';
import { own } from './pages';

/** Every CSS animation and transition that is running. */
const running = (page: Page): Promise<string[]> =>
  page.evaluate(() =>
    document.getAnimations().map((animation) => {
      const target = (animation.effect as KeyframeEffect | null)?.target;
      const what =
        animation instanceof CSSAnimation
          ? `animation ${animation.animationName}`
          : animation instanceof CSSTransition
            ? `transition of ${animation.transitionProperty}`
            : 'animation';
      return target?.closest('.angular-flow__edge.animated')
        ? `${what} on an animated edge`
        : `${what} on ${target?.getAttribute('class') ?? 'nothing'}`;
    }),
  );

test('records what moves with prefers-reduced-motion: reduce', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page, own.components);
  const moving = new Set(await running(page));

  // A connection being drawn.
  const handle = page.locator('.angular-flow__node[data-id="b"] .angular-flow__handle.source');
  const from = await handle.boundingBox();
  if (!from) throw new Error('The handle is not on the page.');
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(from.x + 100, from.y + 100, { steps: 5 });
  await expect(page.locator('.angular-flow__connection')).toBeAttached();
  for (const found of await running(page)) moving.add(found);
  await page.mouse.up();

  // The viewport. Zooming by a button has no duration; the fit of these controls asks for one second.
  // Every frame is looked at in the page: a slow machine may ask only when the transition is over.
  const watch = (): Promise<void> =>
    page.locator('.angular-flow__viewport').evaluate((element) => {
      const seen = new Set<string>();
      const look = (): void => {
        seen.add(getComputedStyle(element).transform);
        requestAnimationFrame(look);
      };
      look();
      Object.assign(window, { transformsSeen: seen });
    });
  const places = (): Promise<number> =>
    page.evaluate(() => (window as unknown as { transformsSeen: Set<string> }).transformsSeen.size);
  const controls = page.locator('wl-controls.horizontal');
  for (const [name, found] of [
    ['Zoom In', 'viewport transition of the zoom button'],
    ['Fit View', 'viewport transition of the fit view button'],
  ] as const) {
    await watch();
    await controls.getByRole('button', { name }).press('Enter');
    // Longer than the transition that was asked for.
    await page.waitForTimeout(1500);
    // Where it was and where it is now; a place in between is a transition.
    if ((await places()) > 2) moving.add(found);
  }

  expectFindings(moving, MOTION);
});
