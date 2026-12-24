import { Component, ViewEncapsulation, signal } from '@angular/core';
import { Wireloom, type Edge } from '@wireloom/core';
import { Background } from '@wireloom/core/background';
import { OperatorNode, ResultNode, ValueNode, type MathNode } from './math-nodes';

/** Values travel along the edges: type a number or choose an operator, and the result follows. */
@Component({
  selector: 'app-advanced-math',
  imports: [Background, Wireloom],
  template: `
    <div class="advanced math-page">
      <wire-loom fitView [(nodes)]="nodes" [(edges)]="edges" [nodeTypes]="nodeTypes">
        <wl-background />
      </wire-loom>
    </div>
  `,
  styles: `
    .math-page input {
      width: 70px;
    }
    .math-page button {
      min-width: 28px;
    }
    .math-page button[aria-pressed='true'] {
      background: #222;
      color: #fff;
    }
  `,
  styleUrl: '../advanced.css',
  encapsulation: ViewEncapsulation.None,
})
export default class MathFlow {
  protected readonly nodeTypes = { value: ValueNode, operator: OperatorNode, result: ResultNode };

  protected readonly nodes = signal<MathNode[]>([
    { id: '1', type: 'value', data: { value: 10 }, position: { x: 0, y: 0 } },
    { id: '2', type: 'value', data: { value: 30 }, position: { x: 0, y: 100 } },
    { id: '3', type: 'operator', data: { operator: '+' }, position: { x: 400, y: 35 } },
    { id: '4', type: 'result', data: {}, position: { x: 700, y: 40 } },
  ]);
  protected readonly edges = signal<Edge[]>([
    { id: 'e1-3', source: '1', target: '3', targetHandle: 'target-a', animated: true },
    { id: 'e2-3', source: '2', target: '3', targetHandle: 'target-b', animated: true },
    { id: 'e3-4', source: '3', target: '4', animated: true },
  ]);
}
