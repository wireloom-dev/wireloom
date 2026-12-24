import type { Provider } from '@angular/core';
import type { FlowToolResult, JsonSchema } from '@wireloom/kernel';
import type { FlowToolCallOptions } from '@wireloom/primitives';

/** A tool as the browser would list it. */
export interface RegisteredWebMcpTool {
  /** The name an agent calls. */
  readonly name: string;
  /** A short name for people. */
  readonly title?: string;
  /** What the tool does. */
  readonly description: string;
  /** The shape of the input. */
  readonly inputSchema: JsonSchema;
  /** What the browser is told about the tool. */
  readonly annotations: {
    /** Whether the tool changes nothing. */
    readonly readOnlyHint: boolean;
    /** Whether a call may ask the application first. */
    readonly consequentialHint: boolean;
    /** Whether the result has text the application does not control. */
    readonly untrustedContentHint: boolean;
  };
}

/** Takes the place of the browser in a test. Get it with `TestBed.inject()`. */
export abstract class WebMcpTestingController {
  /** The tools all flows have registered now. */
  abstract tools(): readonly RegisteredWebMcpTool[];

  /**
   * Calls a tool as an agent would.
   *
   * @param name - the name of the tool
   * @param input - what the agent sends
   * @param options - how to cancel the call
   */
  abstract call(name: string, input: unknown, options?: FlowToolCallOptions): Promise<FlowToolResult>;
}

/** Registers the tools of `withWebMcp()` with a `WebMcpTestingController` and not with the browser. */
export function provideWebMcpTesting(): Provider[] {
  throw new Error('Not implemented yet: WP-196.');
}
