import { provideFlowBehavior, type WireloomFeature } from '@wireloom/primitives';
import { registerTools } from './register-tools';
import { WEB_MCP_OPTIONS, type WebMcpOptions } from './web-mcp-options';

/**
 * Registers the tools of `withAgentTools()` with the browser while a flow exists, for the agent of the browser.
 * A tool is registered while it can run. It does nothing on the server and in a browser without WebMCP.
 *
 * On a page with several flows give each one a `prefix` in `withAgentTools()`: the browser takes a name once.
 *
 * WebMCP is a draft. What a browser shows of a tool may change with it.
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
  return {
    providers: [{ provide: WEB_MCP_OPTIONS, useValue: options }, ...provideFlowBehavior(registerTools)],
  };
}
