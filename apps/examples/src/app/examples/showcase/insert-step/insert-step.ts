import { Component, ViewEncapsulation, input, signal } from '@angular/core';
import { Handle, WlNoDrag, WlNoKey, Wireloom, injectFlow, type Edge, type Node } from '@wireloom/core';
import { Background } from '@wireloom/core/background';
import { Controls } from '@wireloom/core/controls';
import { InsertEdge } from './insert-edge';

type StepNode = Node<{ title: string; line: string }, 'step'>;

@Component({
  selector: 'app-insert-step-node',
  imports: [Handle, WlNoDrag, WlNoKey],
  template: `
    <wl-handle type="target" position="top" />
    <div class="card">
      <header>
        <i></i
        ><input
          #title
          type="text"
          aria-label="Title"
          wlNoDrag
          wlNoKey
          [value]="data().title"
          (change)="name(title.value)"
        />
      </header>
      <p>{{ data().line }}</p>
    </div>
    <wl-handle type="source" position="bottom" />
  `,
})
export class Step {
  readonly id = input.required<string>();
  readonly data = input.required<StepNode['data']>();
  private readonly flow = injectFlow();

  protected name(title: string): void {
    this.flow.updateNodeData(this.id(), { title, line: 'Named by you' });
  }
}

const step = (id: string, y: number, title: string, line: string): StepNode => ({
  id,
  type: 'step',
  position: { x: 0, y },
  data: { title, line },
});

/** A workflow that grows from its edges: press a plus, and a step goes between the two others. */
@Component({
  selector: 'app-insert-step',
  imports: [Background, Controls, Wireloom],
  template: `
    <div class="show insert-step">
      <wire-loom
        fitView
        [fitViewOptions]="{ maxZoom: 1, padding: 0.1 }"
        [(nodes)]="nodes"
        [(edges)]="edges"
        [nodeTypes]="nodeTypes"
        [edgeTypes]="edgeTypes"
        [defaultEdgeOptions]="{ type: 'insert' }"
      >
        <wl-background />
        <wl-controls />
      </wire-loom>
    </div>
  `,
  styleUrls: ['../showcase.css', './insert-step.css'],
  encapsulation: ViewEncapsulation.None,
})
export default class InsertStep {
  protected readonly nodeTypes = { step: Step };
  protected readonly edgeTypes = { insert: InsertEdge };
  protected readonly nodes = signal<Node[]>([
    step('form', 0, 'A form is sent', 'Starts the workflow'),
    step('check', 130, 'Check the address', 'Asks the postal service'),
    step('mail', 260, 'Send a mail', 'With the receipt'),
  ]);
  protected readonly edges = signal<Edge[]>([
    { id: 'form-check', type: 'insert', source: 'form', target: 'check' },
    { id: 'check-mail', type: 'insert', source: 'check', target: 'mail' },
  ]);
}
