import { expect, type Page } from '@playwright/test';

/** Opens a page, records all console output and page errors, and marks what the server rendered. */
export async function open(page: Page, query = ''): Promise<string[]> {
  const output: string[] = [];
  page.on('console', (message) => output.push(`${message.type()} ${message.text()}`));
  page.on('pageerror', (error) => output.push(`pageerror ${error.message}`));
  // Parsed nodes arrive before the deferred module script runs: a re-rendered one has no mark.
  await page.addInitScript(() => {
    new MutationObserver((records) => {
      if (document.readyState !== 'loading') return;
      for (const record of records)
        record.addedNodes.forEach((n) => ((n as { fromServer?: boolean }).fromServer = true));
    }).observe(document, { childList: true, subtree: true });
  });
  await page.goto(`/${query}`);
  return output;
}

export const fromServer = (page: Page, selector: string) =>
  page
    .locator(selector)
    .first()
    .evaluate((element) => (element as { fromServer?: boolean }).fromServer === true);

export const ready = (page: Page, count = 1) =>
  expect(page.getByTestId('status').filter({ hasText: 'ready' })).toHaveCount(count);

interface ModelContext {
  getTools(): Promise<{ name: string }[]>;
  executeTool(tool: object, input: object): Promise<string>;
}

export const toolNames = (page: Page) =>
  page.evaluate(async () => {
    const context = (document as unknown as { modelContext: ModelContext }).modelContext;
    return (await context.getTools()).map((tool) => tool.name).sort();
  });

/** What an agent of the browser does: list, pick, execute; the answer is a JSON string. */
export const call = (page: Page, name: string, input: object) =>
  page.evaluate(
    async ([toolName, toolInput]) => {
      const context = (document as unknown as { modelContext: ModelContext }).modelContext;
      const tool = (await context.getTools()).find((entry) => entry.name === toolName);
      if (!tool) throw new Error(`no tool ${toolName as string}`);
      return JSON.parse(await context.executeTool(tool, toolInput as object)) as unknown;
    },
    [name, input] as const,
  );
