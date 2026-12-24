import type { Page } from '@playwright/test';

/** Everything the page writes to the console or throws, but what Angular says in development mode. */
export function listen(page: Page): string[] {
  const lines: string[] = [];
  page.on('console', (message) => {
    const text = message.text();
    if (!/^Angular (is running|hydrated)/.test(text)) lines.push(`${message.type()}: ${text}`);
  });
  page.on('pageerror', (error) => lines.push(error.message));
  return lines;
}
