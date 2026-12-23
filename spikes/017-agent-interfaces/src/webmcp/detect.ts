// One function for the two shapes: what Chrome 158/159 has, and what the draft of 2026-12-23 says.
import type { JsonSchema } from '../tools/json-schema';

/** What the adapter wants registered, independent of either shape. */
export interface WebMcpTool {
  readonly name: string;
  readonly title?: string;
  readonly description: string;
  readonly inputSchema: JsonSchema;
  readonly outputSchema?: JsonSchema;
  readonly readOnly: boolean;
  readonly consequential: boolean;
  readonly untrustedContent: boolean;
  readonly execute: (input: unknown, signal: AbortSignal | undefined) => unknown;
}

export interface WebMcpApi {
  readonly shape: 'model-context' | 'tool-manager';
  /** Rejects on a duplicate or invalid name. Aborting the signal unregisters. */
  register(tool: WebMcpTool, signal: AbortSignal): Promise<void>;
}

type Execute = (input: unknown, options?: { signal?: AbortSignal }) => unknown;
interface Registrar {
  registerTool(tool: object, options: { signal: AbortSignal }): Promise<void> | void;
}
export interface WebMcpGlobal {
  readonly document?: { readonly modelContext?: Partial<Registrar> | undefined };
  readonly navigator?: { readonly modelContext?: Partial<Registrar> | undefined };
  readonly toolManager?: Partial<Registrar> | undefined;
}

const isRegistrar = (value: Partial<Registrar> | undefined): value is Registrar =>
  typeof value?.registerTool === 'function';

export const annotations = (tool: WebMcpTool) => ({
  readOnlyHint: tool.readOnly,
  consequentialHint: tool.consequential,
  untrustedContentHint: tool.untrustedContent,
});

/** `null` without WebMCP, and on a server, where neither object exists. */
export function detectWebMcp(global: WebMcpGlobal = globalThis as unknown as WebMcpGlobal): WebMcpApi | null {
  const context = global.document?.modelContext ?? global.navigator?.modelContext;
  const run =
    (tool: WebMcpTool): Execute =>
    (input, options) =>
      tool.execute(input, options?.signal);
  if (isRegistrar(context)) {
    return {
      shape: 'model-context',
      register: async (tool, signal) => {
        await context.registerTool(
          {
            name: tool.name,
            ...(tool.title ? { title: tool.title } : {}),
            description: tool.description,
            inputSchema: tool.inputSchema,
            ...(tool.outputSchema ? { outputSchema: tool.outputSchema } : {}),
            annotations: annotations(tool),
            execute: run(tool),
          },
          { signal },
        );
      },
    };
  }
  const manager = global.toolManager;
  if (isRegistrar(manager)) {
    return {
      shape: 'tool-manager',
      register: async (tool, signal) => {
        await manager.registerTool(
          {
            name: tool.name,
            naturalLanguageProperties: {
              ...(tool.title ? { title: tool.title } : {}),
              description: tool.description,
              inputSchema: tool.inputSchema,
              // Required by the draft's IDL.
              outputSchema: tool.outputSchema ?? { type: 'object' },
              annotations: {
                effectHint: tool.consequential ? 'consequential' : tool.readOnly ? 'none' : 'modifies',
                outputTrustHint: tool.untrustedContent ? 'untrusted' : 'trusted',
              },
            },
            execute: run(tool),
          },
          { signal },
        );
      },
    };
  }
  return null;
}
