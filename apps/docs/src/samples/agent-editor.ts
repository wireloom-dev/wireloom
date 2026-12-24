import { Component, inject, signal } from '@angular/core';
import { Wireloom, provideWireloom, type Edge, type Node } from '@wireloom/core';
import { withAgentTools } from '@wireloom/primitives/agent-tools';
import { withWebMcp } from '@wireloom/primitives/webmcp';

/** Your own dialog; here the one of the browser. */
export class ConfirmDialog {
  ask(question: string): boolean {
    return confirm(question);
  }
}

@Component({
  selector: 'app-agent-editor',
  imports: [Wireloom],
  providers: [
    ConfirmDialog,
    provideWireloom(
      withAgentTools({
        expose: ['graph.describe', 'graph.addNodes', 'graph.addEdges', 'graph.remove', 'viewport.fitView'],
        // What an agent may see of a node.
        project: { node: ({ id, type, position }) => ({ id, type, position }) },
        // Without this function a deletion goes ahead unasked.
        confirm: (call) => inject(ConfirmDialog).ask(`Let the assistant run ${call.name}?`),
      }),
      withWebMcp(),
    ),
  ],
  template: `<wire-loom [(nodes)]="nodes" [(edges)]="edges" />`,
})
export class AgentEditor {
  protected readonly nodes = signal<Node[]>([{ id: 'a', position: { x: 0, y: 0 }, data: { label: 'A' } }]);
  protected readonly edges = signal<Edge[]>([]);
}
