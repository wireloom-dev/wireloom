import { InjectionToken } from '@angular/core';

/** Options of `withWebMcp()`. */
export interface WebMcpOptions {
  /**
   * Other origins that may see and call the tools, when the page is in a frame or has frames: `https://app.example`.
   * None by default. The browser takes no wildcard, and refuses every tool when one of the origins is not secure.
   */
  readonly exposedTo?: readonly string[];
}

/** Who may call the tools. The nearest `withWebMcp()` wins. */
export const WEB_MCP_OPTIONS = new InjectionToken<WebMcpOptions>('wireloom WebMCP options');
