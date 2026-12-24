import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import type { Page } from '@playwright/test';
import { closeBrowser, takePicture } from '../../apps/docs/src/samples/plugins/export/on-the-server';
import { port } from '../../tools/build/playwright.base';
import { expect, open, pages, painted, test } from './support';

// Chromium smooths the text of a page with coloured fringes for the screen, and the text of an image in grey. That is
// a property of the screen and not of the picture, so here the page is drawn in grey as well.
//
// WebKit puts the text in an image on whole CSS pixels, also on a screen that has two pixels for each. There the text of
// a picture can be half a CSS pixel beside the text of the page (measured: 4,141 of 3.4 million pixels differ), which no
// SVG can change. So all browsers compare on a screen with one pixel for each, as the other two do anyway.
test.use({
  deviceScaleFactor: 1,
  launchOptions: async ({ browserName }, use) => {
    await use(browserName === 'chromium' ? { args: ['--disable-lcd-text'] } : {});
  },
});

pages('export');

const name = 'export-picture';

/**
 * How many pixels may differ, of about a million. WebKit draws the same. Chromium differs in the last steps of a colour
 * in a gradient, which are not counted, and in fewer than ten pixels where a rounded line is smoothed. Firefox has no
 * look for a checkbox in an image, so the four on the page are drawn by the export; everything else is the same.
 */
const tolerated = (browser: string): number => (browser === 'firefox' ? 4 * 14 * 14 : 20);

/** How many pixels of two screenshots differ by more than nobody sees, 8 of 255 in one colour. */
const difference = (page: Page, one: Buffer, other: Buffer): Promise<number> =>
  page.evaluate(
    async (files) => {
      const [first, second] = await Promise.all(
        files.map(async (file) => {
          const image = new Image();
          image.src = `data:image/png;base64,${file}`;
          await image.decode();
          const canvas = document.createElement('canvas');
          canvas.width = image.width;
          canvas.height = image.height;
          const context = canvas.getContext('2d');
          if (!context) throw new Error('no canvas');
          // What is transparent is seen on white.
          context.fillStyle = '#fff';
          context.fillRect(0, 0, image.width, image.height);
          context.drawImage(image, 0, 0);
          return context.getImageData(0, 0, image.width, image.height).data;
        }),
      );
      if (first?.length !== second?.length || !first || !second) throw new Error('not of one size');
      let count = 0;
      for (let at = 0; at < first.length; at += 4) {
        if ([0, 1, 2].some((colour) => Math.abs((first[at + colour] ?? 0) - (second[at + colour] ?? 0)) > 8))
          count += 1;
      }
      return count;
    },
    [one.toString('base64'), other.toString('base64')],
  );

/** Presses a button of the page and waits for its picture. */
const make = async (page: Page, what: string): Promise<{ width: number; height: number }> => {
  await page.getByRole('button', { name: what }).click();
  const picture = page.getByRole('img', { name: 'The exported diagram' });
  await expect(picture).toBeVisible();
  return picture.evaluate(async (image: HTMLImageElement) => {
    await image.decode();
    return { width: image.naturalWidth, height: image.naturalHeight };
  });
};

/** The flow on the page, and the picture loaded again and laid over it at the same place. */
const compare = async (page: Page, at: { x: number; y: number }, size: { width: number; height: number }) => {
  await page.addStyleTag({
    content: '.angular-flow__panel, .angular-flow__minimap { display: none !important }',
  });
  const box = await page.locator('wire-loom').boundingBox();
  if (!box) throw new Error('not on the page');
  await page.mouse.move(0, 0);
  const clip = { x: box.x + at.x, y: box.y + at.y, ...size };
  await painted(page);
  const live = await page.screenshot({ clip });
  await page.evaluate(({ x, y }) => {
    const image = document.querySelector('aside img');
    if (!(image instanceof HTMLImageElement)) throw new Error('no picture');
    image.style.cssText = `position: fixed; z-index: 9999; left: ${String(x)}px; top: ${String(y)}px; max-width: none; border: 0`;
    // The picture may be transparent, and is compared without the flow behind it.
    const flow = document.querySelector<HTMLElement>('wire-loom');
    if (flow) flow.style.opacity = '0';
  }, clip);
  await painted(page);
  const picture = await page.screenshot({ clip });
  await test.info().attach('live', { body: live, contentType: 'image/png' });
  await test.info().attach('picture', { body: picture, contentType: 'image/png' });
  return difference(page, live, picture);
};

test('an exported SVG of the visible part, loaded again, looks like the flow', async ({ page, browserName }) => {
  await open(page, name);
  const size = await make(page, 'visible part');
  expect(await compare(page, { x: 0, y: 0 }, size)).toBeLessThanOrEqual(tolerated(browserName));
});

test('an exported SVG of the whole diagram, loaded again, looks like the flow', async ({ page, browserName }) => {
  // Wide enough to have the whole diagram on the screen to compare it with.
  await page.setViewportSize({ width: 2400, height: 900 });
  await open(page, name);
  const size = await make(page, 'whole as SVG');
  // The nodes begin at (40, 60) and end at (1900, 704), and there are 20 pixels around them.
  expect(size).toEqual({ width: 1900, height: 684 });
  expect(await compare(page, { x: 20, y: 40 }, size)).toBeLessThanOrEqual(tolerated(browserName));
});

test('a PNG has the whole diagram in the resolution that was asked for, and the flow stays where it was', async ({
  page,
}) => {
  await open(page, name);
  await page.getByRole('checkbox', { name: 'render only what is visible' }).check();
  await expect(page.locator('.angular-flow__node')).toHaveCount(4);
  const before = await page.locator('wire-loom').evaluate((flow) => flow.outerHTML);
  // Nobody has scrolled to the archive, so it is not on the page.
  expect(before).not.toContain('Name of archive');
  expect(await make(page, 'whole as PNG')).toEqual({ width: 3800, height: 1368 });
  const colors = await page.getByRole('img', { name: 'The exported diagram' }).evaluate((image: HTMLImageElement) => {
    const canvas = document.createElement('canvas');
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    context?.drawImage(image, 0, 0);
    // The corner, the stripes at the left of the shop and of the archive, and the shadow at the right of the shop, five
    // pixels beside it, where it is hardly there. WebKit makes it a grey bar when it enlarges a picture.
    return [
      [4, 4],
      [46, 200],
      [3366, 1200],
      [450, 290],
    ].map(([x = 0, y = 0]) => [...(context?.getImageData(x, y, 1, 1).data ?? [])]);
  });
  expect(Math.min(...(colors.pop() ?? []))).toBeGreaterThan(240);
  expect(colors).toEqual([
    [255, 255, 255, 255],
    [37, 99, 235, 255],
    [194, 65, 12, 255],
  ]);
  await expect.poll(() => page.locator('wire-loom').evaluate((flow) => flow.outerHTML)).toBe(before);
});

test('the recipe for a server makes a PNG of a page, with the labels of its edges', async ({ page, browserName }) => {
  // It starts a Chromium of its own, whatever the browser of this test is.
  test.skip(browserName !== 'chromium', 'The recipe is the same in every run.');
  const address = port(4209 + 5);
  const server = spawn(process.execPath, ['server.mjs'], {
    cwd: fileURLToPath(new URL('../../dist/ssr-fixture/server/', import.meta.url)),
    env: { ...process.env, PORT: address },
    stdio: 'ignore',
  });
  try {
    const url = `http://localhost:${address}/examples/export-server`;
    await expect
      .poll(
        () =>
          fetch(url).then(
            ({ status }) => status,
            () => 0,
          ),
        { timeout: 20_000 },
      )
      .toBe(200);
    const png = await takePicture(url, 2);
    await test.info().attach('picture', { body: png, contentType: 'image/png' });
    // The same page in the browser of the test.
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto(url);
    await expect(page.getByText('places')).toBeVisible();
    await painted(page);
    const live = await page.locator('wire-loom').screenshot();
    const size = await page.evaluate(
      async ([one = '', other = '']) => {
        const images = [one, other].map((file) => Object.assign(new Image(), { src: `data:image/png;base64,${file}` }));
        await Promise.all(images.map((image) => image.decode()));
        return images.map(({ naturalWidth, naturalHeight }) => [naturalWidth, naturalHeight]);
      },
      [png.toString('base64'), live.toString('base64')],
    );
    expect(size).toEqual([
      [2400, 960],
      [1200, 480],
    ]);
    // At the scale of the page it is what the browser shows.
    expect(await difference(page, await takePicture(url, 1), live)).toBeLessThanOrEqual(20);
  } finally {
    await closeBrowser();
    server.kill();
  }
});
