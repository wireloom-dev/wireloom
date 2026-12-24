import { Component, inject, signal } from '@angular/core';
import { Panel, Wireloom, provideWireloom, type Edge, type Node } from '@wireloom/core';
import { withAgentTools } from '@wireloom/primitives/agent-tools';
import { withWebMcp } from '@wireloom/primitives/webmcp';
import { AskUser, Questions } from '../ask-user';
import { ToolPanel } from './tool-panel';

/**
 * The tools an AI agent finds in a flow, with `withAgentTools()`. The panel lists them and calls one as an agent
 * does. `withWebMcp()` registers the same tools with the browser, when it has WebMCP.
 */
@Component({
  selector: 'app-agent-tools',
  imports: [AskUser, Panel, ToolPanel, Wireloom],
  providers: [
    Questions,
    provideWireloom(withAgentTools({ confirm: (call) => inject(Questions).ask(call) }), withWebMcp()),
  ],
  template: `
    <wire-loom [(nodes)]="nodes" [(edges)]="edges" fitView [fitViewOptions]="{ maxZoom: 1 }">
      <wl-panel position="top-right"><app-tool-panel /></wl-panel>
    </wire-loom>
    <app-ask-user />
  `,
})
export default class AgentTools {
  protected readonly nodes = signal<Node[]>([
    { id: 'plan', type: 'input', data: { label: 'Plan' }, position: { x: 0, y: 0 } },
    { id: 'build', data: { label: 'Build' }, position: { x: 0, y: 100 } },
    { id: 'test', type: 'output', data: { label: 'Test' }, position: { x: 0, y: 200 } },
  ]);
  protected readonly edges = signal<Edge[]>([
    { id: 'plan-build', source: 'plan', target: 'build' },
    { id: 'build-test', source: 'build', target: 'test' },
  ]);
}
