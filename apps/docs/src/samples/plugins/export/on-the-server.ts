import { chromium, type Browser } from '@playwright/test';

/** Starting a browser takes much longer than a picture, so one serves them all. */
let browser: Promise<Browser> | undefined;

/** Makes a PNG of the first flow of a page your Angular server renders. */
export async function takePicture(url: string, pixelRatio = 2): Promise<Buffer> {
  browser ??= chromium.launch();
  const context = await (await browser).newContext({ deviceScaleFactor: pixelRatio });
  try {
    const page = await context.newPage();
    await page.goto(url);
    const flow = page.locator('wire-loom').first();
    // The server has drawn everything but the labels of the edges: they are hidden until the browser has measured them.
    await flow.locator('[visibility="hidden"] > .angular-flow__edge-text').first().waitFor({ state: 'detached' });
    return await flow.screenshot({ omitBackground: true });
  } finally {
    await context.close();
  }
}

/** For the end of the process. */
export async function closeBrowser(): Promise<void> {
  const open = await browser;
  browser = undefined;
  await open?.close();
}
