import { expect, type Page } from '@playwright/test';
import { settle } from './flow';

/** What has the focus, in the words of the specs. */
export function focused(page: Page): Promise<string> {
  return page.evaluate(() => {
    const element = document.activeElement;
    if (!element || element === document.body) return 'body';
    const id = element.getAttribute('data-id') ?? '';
    if (element.classList.contains('angular-flow__node')) return `node ${id}`;
    if (element.classList.contains('angular-flow__edge')) return `edge ${id}`;
    return element.getAttribute('aria-label') ?? (element.textContent.trim() || element.tagName.toLowerCase());
  });
}

/** Pixels that may differ between two repaints of the same thing; an outline or a ring changes hundreds. */
const NOISE = 8;

/**
 * Whether the focus can be seen: the element and the pixels around it are not the same without the focus. It
 * says nothing about how well it can be seen; GAPS.md has the numbers.
 */
export async function focusIsVisible(page: Page): Promise<boolean> {
  const element = await page.evaluateHandle(() => document.activeElement as HTMLElement);
  const box = await element.boundingBox();
  if (!box) return false;
  const around = 6;
  const clip = {
    x: Math.max(box.x - around, 0),
    y: Math.max(box.y - around, 0),
    width: box.width + 2 * around,
    height: box.height + 2 * around,
  };
  const shoot = async (): Promise<Buffer> => {
    await settle(page);
    return page.screenshot({ clip, animations: 'disabled', caret: 'hide' });
  };
  const withFocus = await shoot();
  await element.evaluate((node) => {
    node.blur();
  });
  const without = await shoot();
  await element.evaluate((node) => {
    node.focus({ preventScroll: true, focusVisible: true });
  });
  // The indicator is back, or the next step would compare something else.
  expect(await changedPixels(page, withFocus, await shoot())).toBeLessThanOrEqual(NOISE);
  return (await changedPixels(page, withFocus, without)) > NOISE;
}

/**
 * How many pixels of two pictures of one place differ. A repaint moves the smoothed pixels of a line by up to
 * about 10 of 255, so only a difference above 24 counts.
 */
function changedPixels(page: Page, first: Buffer, second: Buffer): Promise<number> {
  return page.evaluate(
    async (urls) => {
      const [a, b] = await Promise.all(
        urls.map(async (url) => {
          const image = new Image();
          image.src = url;
          await image.decode();
          const canvas = document.createElement('canvas');
          canvas.width = image.width;
          canvas.height = image.height;
          const context = canvas.getContext('2d');
          if (!context) throw new Error('There is no canvas.');
          context.drawImage(image, 0, 0);
          return context.getImageData(0, 0, image.width, image.height).data;
        }),
      );
      if (!a || !b) return 0;
      let changed = 0;
      for (let index = 0; index < a.length; index += 4) {
        const channels = [0, 1, 2].map((channel) => Math.abs((a[index + channel] ?? 0) - (b[index + channel] ?? 0)));
        if (Math.max(...channels) > 24) changed++;
      }
      return changed;
    },
    [first, second].map((picture) => 'data:image/png;base64,' + picture.toString('base64')),
  );
}

/** Every stop of the Tab key, from the start of the page until it leaves it. */
export async function tabOrder(page: Page): Promise<string[]> {
  const stops: string[] = [];
  for (let presses = 0; presses < 40; presses++) {
    await page.keyboard.press('Tab');
    const stop = await focused(page);
    if (stop === 'body' || stop === stops[0]) break;
    stops.push(stop);
  }
  return stops;
}
