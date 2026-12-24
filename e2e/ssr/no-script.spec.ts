// The picture of a page without a script, and of the same page after its scripts have run.
import { expect, test, type Page } from '@playwright/test';
import { hydrate } from './expect-hydrates';
import { MODES } from './pages';

/** The flow, without the text of a built-in label: as upstream it is hidden until the browser has measured it. */
const picture = (page: Page) =>
  page.locator('.frame').screenshot({
    animations: 'disabled',
    style: '.angular-flow__edge-textwrapper { display: none }',
  });

/** How many pixels of two pictures are not the same to the eye. The edges of a letter may differ a little. */
function difference(page: Page, pictures: readonly Buffer[]): Promise<number> {
  return page.evaluate(
    async (sources) => {
      const [before, after] = await Promise.all(
        sources.map(async (source) => {
          const image = new Image();
          image.src = `data:image/png;base64,${source}`;
          await image.decode();
          const canvas = document.createElement('canvas');
          canvas.width = image.width;
          canvas.height = image.height;
          const context = canvas.getContext('2d');
          context?.drawImage(image, 0, 0);
          return context?.getImageData(0, 0, image.width, image.height).data;
        }),
      );
      if (!before || before.length !== after?.length) return Infinity;
      const different = new Set<number>();
      before.forEach((value, at) => {
        if (Math.abs(value - (after[at] ?? NaN)) > 64) different.add(at >> 2);
      });
      return different.size;
    },
    pictures.map((one) => one.toString('base64')),
  );
}

for (const { mode, base } of MODES) {
  for (const name of ['sized', 'headless', 'custom']) {
    test(`${name}, ${mode}: without scripts the page looks as it does with them`, async ({
      browser,
      page,
      baseURL,
    }) => {
      const context = await browser.newContext({ javaScriptEnabled: false, viewport: page.viewportSize() });
      const still = await context.newPage();
      await still.goto(`${baseURL ?? ''}${base}${name}`);
      const before = await picture(still);
      await context.close();
      await test.info().attach('without scripts', { body: before, contentType: 'image/png' });

      await hydrate(page, base + name);
      const after = await picture(page);
      await test.info().attach('hydrated', { body: after, contentType: 'image/png' });
      expect(await difference(page, [before, after])).toBe(0);
    });
  }
}
