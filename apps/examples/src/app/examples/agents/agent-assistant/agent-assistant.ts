import { Component, signal } from '@angular/core';
import { Panel, Wireloom, provideWireloom, type Edge, type Node } from '@wireloom/core';
import { withAgentTools } from '@wireloom/primitives/agent-tools';
import { withWebMcp } from '@wireloom/primitives/webmcp';
import { ScriptedAssistant } from './scripted-assistant';

/**
 * An assistant builds a diagram tool by tool, while you can go on editing. It is a script: no model and no
 * network. What it may do is the list in `expose`, and `withWebMcp()` offers the same to the agent of the browser.
 */
@Component({
  selector: 'app-agent-assistant',
  imports: [Panel, ScriptedAssistant, Wireloom],
  providers: [
    provideWireloom(
      withAgentTools({
        expose: ['graph.describe', 'graph.addNodes', 'graph.addEdges', 'graph.moveNodes', 'viewport.fitView'],
      }),
      withWebMcp(),
    ),
  ],
  template: `
    <wire-loom [(nodes)]="nodes" [(edges)]="edges" fitView [fitViewOptions]="{ maxZoom: 1 }">
      <wl-panel position="top-left"><app-scripted-assistant /></wl-panel>
    </wire-loom>
  `,
})
export default class AgentAssistant {
  protected readonly nodes = signal<Node[]>([
    { id: 'idea', type: 'input', data: { label: 'Idea' }, position: { x: 0, y: 0 } },
  ]);
  protected readonly edges = signal<Edge[]>([]);
}
