import type { FlowToolResult } from '@wireloom/kernel';
import type { FlowToolCallOptions } from '@wireloom/primitives';
import type { WebMcpBinding, WebMcpRegistration, WebMcpTool } from '@wireloom/primitives/webmcp';
import { WebMcpTestingController, type RegisteredWebMcpTool } from './web-mcp-testing-controller';

/** What a browser passes on: a copy of plain data. */
const copy = (value: unknown): unknown => (value === undefined ? undefined : JSON.parse(JSON.stringify(value)));

/** Keeps the rules a browser keeps, and lists the tools by name as it does. */
export class FakeModelContext extends WebMcpTestingController implements WebMcpBinding {
  private readonly registered = new Map<string, WebMcpTool>();

  available(): boolean {
    return true;
  }

  register(tool: WebMcpTool, { signal }: WebMcpRegistration): Promise<void> {
    const { name } = tool;
    if (signal.aborted) return Promise.reject(signal.reason as Error);
    if (!/^[\w.-]{1,128}$/.test(name)) return Promise.reject(new Error('Invalid tool name'));
    if (this.registered.has(name)) return Promise.reject(new Error('Duplicate tool name'));
    this.registered.set(name, tool);
    signal.addEventListener('abort', () => this.registered.delete(name), { once: true });
    return Promise.resolve();
  }

  override tools(): readonly RegisteredWebMcpTool[] {
    return [...this.registered.values()]
      .sort((a, b) => (a.name < b.name ? -1 : 1))
      .map(({ name, title, description, inputSchema, readOnly, consequential, untrustedContent }) => ({
        name,
        ...(title !== undefined && { title }),
        description,
        inputSchema,
        annotations: {
          readOnlyHint: readOnly,
          consequentialHint: consequential,
          untrustedContentHint: untrustedContent,
        },
      }));
  }

  override async call(name: string, input: unknown, options: FlowToolCallOptions = {}): Promise<FlowToolResult> {
    const tool = this.registered.get(name);
    if (!tool) {
      const names = this.tools().map((each) => each.name);
      throw new Error(`No tool "${name}" is registered. There are: ${names.join(', ') || 'none'}.`);
    }
    return copy(await tool.execute(copy(input), options.signal)) as FlowToolResult;
  }
}
