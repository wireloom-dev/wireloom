import type { Provider } from '@angular/core';
import { WEB_MCP_BINDING } from '@wireloom/primitives/webmcp';
import { FakeModelContext } from './fake-model-context';
import { WebMcpTestingController } from './web-mcp-testing-controller';

/**
 * Registers the tools of `withWebMcp()` with a `WebMcpTestingController` and not with the browser.
 *
 * @example
 * ```ts
 * TestBed.configureTestingModule({ providers: [provideWireloomTesting(), provideWebMcpTesting()] });
 * // After the first render of a flow with withAgentTools() and withWebMcp():
 * const agent = TestBed.inject(WebMcpTestingController);
 * expect(agent.tools().map(({ name }) => name)).toContain('graph_addNodes');
 * expect(await agent.call('graph_remove', { nodes: ['a'] })).toMatchObject({ ok: true });
 * ```
 */
export function provideWebMcpTesting(): Provider[] {
  return [
    { provide: WebMcpTestingController, useClass: FakeModelContext },
    { provide: WEB_MCP_BINDING, useExisting: WebMcpTestingController },
  ];
}
