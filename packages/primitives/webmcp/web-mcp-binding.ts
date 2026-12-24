import { DOCUMENT, InjectionToken, inject } from '@angular/core';
import type { JsonSchema } from '@wireloom/kernel';
import type { FlowTool } from '@wireloom/primitives';

/*
 * The one file that names the browser API, WebMCP. It is a draft, and it has two shapes:
 *
 * - `document.modelContext`, before Chrome 152 `navigator.modelContext`: what Chrome and Edge have behind a flag.
 * - `window.toolManager`: what the draft of 2026-12-24 says. No browser had it when this was written.
 *
 * Angular's own functions for WebMCP are experimental and know only the first one. ADR-0017 says when to use them.
 */

/**
 * A tool as the adapter wants it registered, whatever the browser calls the parts.
 *
 * @internal
 */
export interface WebMcpTool extends FlowTool {
  /** The shape of the answer. One of the two shapes requires it. */
  readonly outputSchema: JsonSchema;
  /** Runs the tool. It never rejects. The signal aborts when the agent ends the call. */
  readonly execute: (input: unknown, signal?: AbortSignal) => Promise<unknown>;
}

/**
 * How long a tool is registered, and who sees it.
 *
 * @internal
 */
export interface WebMcpRegistration {
  /** The tool is gone when this aborts. */
  readonly signal: AbortSignal;
  /** The other origins that may call the tool. */
  readonly exposedTo: readonly string[];
}

/**
 * What the adapter needs of a browser.
 *
 * @internal
 */
export interface WebMcpBinding {
  /** Whether the browser has WebMCP. */
  available(): boolean;
  /**
   * Registers a tool until the signal aborts. Rejects when the browser does not take it, and when the signal
   * aborts first.
   */
  register(tool: WebMcpTool, registration: WebMcpRegistration): Promise<void>;
}

/** Both shapes have this method. What it takes differs. */
interface Registrar {
  registerTool(tool: object, options: object): unknown;
}

const isRegistrar = (value: unknown): value is Registrar =>
  typeof (value as Partial<Registrar> | null | undefined)?.registerTool === 'function';

/** The browser that runs the page. */
class BrowserBinding implements WebMcpBinding {
  private readonly document = inject(DOCUMENT) as {
    readonly modelContext?: unknown;
    readonly defaultView?: {
      readonly toolManager?: unknown;
      readonly navigator?: { readonly modelContext?: unknown };
    } | null;
  };

  available(): boolean {
    return isRegistrar(this.context()) || isRegistrar(this.manager());
  }

  async register(tool: WebMcpTool, { signal, exposedTo }: WebMcpRegistration): Promise<void> {
    const { name, title, description, inputSchema, outputSchema, readOnly, consequential, untrustedContent } = tool;
    const described = { ...(title !== undefined && { title }), description, inputSchema, outputSchema };
    const execute = (input: unknown, options?: { readonly signal?: AbortSignal }): Promise<unknown> =>
      tool.execute(input, options?.signal);

    const context = this.context();
    if (isRegistrar(context)) {
      const annotations = {
        readOnlyHint: readOnly,
        consequentialHint: consequential,
        untrustedContentHint: untrustedContent,
      };
      await context.registerTool(
        { name, ...described, annotations, execute },
        // Left out when it is empty, so that the browser decides and nobody else is named.
        { signal, ...(exposedTo.length > 0 && { exposedTo }) },
      );
      return;
    }
    const manager = this.manager();
    if (!isRegistrar(manager)) throw new Error('This browser has no WebMCP.');
    const annotations = {
      effectHint: consequential ? 'consequential' : readOnly ? 'none' : 'modifies',
      outputTrustHint: untrustedContent ? 'untrusted' : 'trusted',
    };
    await manager.registerTool(
      { name, naturalLanguageProperties: { ...described, annotations }, execute },
      { signal, ...(exposedTo.length > 0 && { exposedToOrigins: exposedTo }) },
    );
  }

  private context(): unknown {
    return this.document.modelContext ?? this.document.defaultView?.navigator?.modelContext;
  }

  private manager(): unknown {
    return this.document.defaultView?.toolManager;
  }
}

/**
 * The browser, or what stands in for it in a test.
 *
 * @internal
 */
export const WEB_MCP_BINDING: InjectionToken<WebMcpBinding> = new InjectionToken<WebMcpBinding>(
  'wireloom WebMCP binding',
  { providedIn: 'root', factory: () => new BrowserBinding() },
);
