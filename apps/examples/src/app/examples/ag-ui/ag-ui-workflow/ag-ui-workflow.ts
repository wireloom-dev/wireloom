import { Component, signal } from '@angular/core';
import { Panel, Wireloom, type Edge, type Node, type NodeTypes } from '@wireloom/core';
import { RunPanel } from './run-panel';
import { StepNode } from './step-node';

const parts = [
  ['collect', 'Collect the data'],
  ['write', 'Write the report'],
  ['approve', 'Get an approval'],
  ['publish', 'Publish'],
] as const;

/**
 * A workflow that shows what an agent does. Each node lights up while its step runs. The agent stops for a question
 * and goes on with your answer. Nothing here lets the agent change the diagram, so the flow needs no agent tools.
 */
@Component({
  selector: 'app-ag-ui-workflow',
  imports: [Panel, RunPanel, Wireloom],
  template: `
    <wire-loom [(nodes)]="nodes" [(edges)]="edges" [nodeTypes]="nodeTypes" fitView [fitViewOptions]="{ maxZoom: 1 }">
      <wl-panel position="top-left"><app-run-panel /></wl-panel>
    </wire-loom>
  `,
})
export default class AgUiWorkflow {
  protected readonly nodeTypes: NodeTypes = { step: StepNode };
  protected readonly nodes = signal<Node[]>(
    parts.map(([id, label], index) => ({ id, type: 'step', data: { label }, position: { x: 0, y: index * 110 } })),
  );
  protected readonly edges = signal<Edge[]>(
    parts.slice(1).map(([id], index) => ({ id, source: parts[index]?.[0] ?? '', target: id })),
  );
}
