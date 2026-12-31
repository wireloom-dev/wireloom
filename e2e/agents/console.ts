import type { Page } from '@playwright/test';

/** What the driver of the graphics card says about its speed when a test reads the page. No page can prevent it. */
const DRIVER = /^\[\.WebGL-0x[0-9a-f]+\]GL Driver Message \(OpenGL, Performance, /;

/** Everything the page writes to the console or throws, but what Angular says in development mode and the driver. */
export function listen(page: Page): string[] {
  const lines: string[] = [];
  page.on('console', (message) => {
    const text = message.text();
    if (!/^Angular (is running|hydrated)/.test(text) && !DRIVER.test(text)) lines.push(`${message.type()}: ${text}`);
  });
  page.on('pageerror', (error) => lines.push(error.message));
  return lines;
}
