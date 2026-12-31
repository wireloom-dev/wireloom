import { Component, signal } from '@angular/core';
import { Handle, Wireloom, injectNodeContext, provideWireloom, type Edge, type Node } from '@wireloom/core';
import { withAgentTools } from '@wireloom/primitives/agent-tools';

@Component({
  selector: 'app-task-node',
  imports: [Handle],
  template: `
    <wl-handle type="target" position="top" />
    {{ node.data()['icon'] === 'done' ? '✅' : '⏳' }} {{ node.data()['label'] }}
    <wl-handle type="source" position="bottom" />
  `,
})
export class TaskNode {
  protected readonly node = injectNodeContext();
}

@Component({
  selector: 'app-plan',
  imports: [Wireloom],
  providers: [provideWireloom(
    withAgentTools({
      types: {
        nodes: {
          task: {
            description: 'A step of a plan, with an icon in front of its label.',
            data: {
              type: 'object',
              properties: { label: { type: 'string' }, icon: { type: 'string', enum: ['done', 'waiting'] } },
              required: ['label'],
            },
          },
        },
      },
    }),
  )],
  template: `<wire-loom [(nodes)]="nodes" [(edges)]="edges" [nodeTypes]="nodeTypes" />`,
})
export class Plan {
  protected readonly nodeTypes = { task: TaskNode };
  protected readonly nodes = signal<Node[]>([]);
  protected readonly edges = signal<Edge[]>([]);
}
