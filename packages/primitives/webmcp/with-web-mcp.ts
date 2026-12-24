import type { WireloomFeature } from '@wireloom/primitives';

/** Options of `withWebMcp()`. */
export interface WebMcpOptions {
  /** Other origins that may call the tools, when the page is in a frame. None by default. */
  readonly exposedTo?: readonly string[];
}

/**
 * Registers the tools of `withAgentTools()` with the browser while a flow exists. It does nothing on
 * the server and in a browser without WebMCP.
 *
 * @param options - who may call the tools
 *
 * @example
 * ```ts
 * import { withAgentTools } from '@wireloom/primitives/agent-tools';
 *
 * provideWireloom(withAgentTools({ confirm }), withWebMcp());
 * ```
 */
export function withWebMcp(options: WebMcpOptions = {}): WireloomFeature {
  throw new Error('Not implemented yet: WP-196.', { cause: options });
}
