// The agent of these tests is a script. It uses what WebMCP gives to a page: the list of the tools, and a call.
import { expect, type Frame, type Page } from '@playwright/test';
import type { FlowToolResult } from '@wireloom/kernel';

/** A tool as Chromium lists it. */
export interface ListedTool {
  readonly name: string;
  readonly title: string;
  readonly description: string;
  readonly origin: string;
  readonly inputSchema?: object;
  readonly annotations?: {
    readonly readOnlyHint?: boolean;
    readonly consequentialHint?: boolean;
    readonly untrustedContentHint?: boolean;
  };
}

interface ModelContext {
  getTools(options?: { fromOrigins?: string[] }): Promise<ListedTool[]>;
  executeTool(tool: ListedTool, input: object, options?: { signal?: AbortSignal }): Promise<string>;
}
declare global {
  interface Window {
    /** Ends the call `callAndHold` has started. */
    stopCall?: () => void;
    heldCall?: Promise<string>;
  }
}

/** Every tool the page can see, without the window it comes from. */
export const listTools = (page: Page | Frame, fromOrigins: string[] = []): Promise<ListedTool[]> =>
  page.evaluate(async (origins) => {
    const { modelContext } = document as unknown as { modelContext: ModelContext };
    const tools = await modelContext.getTools({ fromOrigins: origins });
    return tools.map(({ name, title, description, origin, inputSchema, annotations }) => ({
      name,
      title,
      description,
      origin,
      ...(inputSchema && { inputSchema }),
      // An object of the browser has its values on the prototype.
      ...(annotations && {
        annotations: {
          readOnlyHint: annotations.readOnlyHint ?? false,
          consequentialHint: annotations.consequentialHint ?? false,
          untrustedContentHint: annotations.untrustedContentHint ?? false,
        },
      }),
    }));
  }, fromOrigins);

export const toolNames = async (page: Page | Frame, fromOrigins?: string[]): Promise<string[]> =>
  (await listTools(page, fromOrigins)).map(({ name }) => name);

/** Waits until a tool is registered, or is not any more. */
export const waitForTool = (page: Page | Frame, name: string, isThere = true): Promise<void> =>
  expect.poll(async () => (await toolNames(page)).includes(name)).toBe(isThere);

/** Calls a tool and returns the text the browser hands to the agent. */
export const callForText = (page: Page | Frame, name: string, input: object, from: string[] = []): Promise<string> =>
  page.evaluate(
    async ({ name, input, from }) => {
      const { modelContext } = document as unknown as { modelContext: ModelContext };
      const tool = (await modelContext.getTools({ fromOrigins: from })).find((each) => each.name === name);
      if (!tool) throw new Error(`There is no tool "${name}".`);
      return modelContext.executeTool(tool, input);
    },
    { name, input, from },
  );

/** Calls a tool of a flow. */
export const call = async (page: Page | Frame, name: string, input: object = {}): Promise<FlowToolResult> =>
  JSON.parse(await callForText(page, name, input)) as FlowToolResult;

/** Starts a call and does not wait for the answer. */
export const callAndHold = (page: Page, name: string, input: object): Promise<void> =>
  page.evaluate(
    async ({ name, input }) => {
      const { modelContext } = document as unknown as { modelContext: ModelContext };
      const tool = (await modelContext.getTools()).find((each) => each.name === name);
      if (!tool) throw new Error(`There is no tool "${name}".`);
      const stop = new AbortController();
      window.stopCall = () => {
        stop.abort();
      };
      window.heldCall = modelContext
        .executeTool(tool, input, { signal: stop.signal })
        .catch((error: unknown) => (error instanceof Error ? error.name : String(error)));
    },
    { name, input },
  );

/** Ends the call, as an agent does that does not want to wait. */
export const stopHeldCall = (page: Page): Promise<void> =>
  page.evaluate(() => {
    window.stopCall?.();
  });

/** What the browser has told the agent about the call, or the name of the error. */
export const heldAnswer = (page: Page): Promise<string | undefined> => page.evaluate(() => window.heldCall);
