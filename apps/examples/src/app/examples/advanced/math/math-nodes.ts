import { Component, computed, input } from '@angular/core';
import { Handle, injectFlow, injectNodeConnections, injectNodesData, type Node } from '@wireloom/core';

export type Operator = '+' | '-' | '*' | '/';
export type ValueNodeType = Node<{ value: number }, 'value'>;
export type OperatorNodeType = Node<{ operator: Operator }, 'operator'>;
export type ResultNodeType = Node<Record<string, never>, 'result'>;
export type MathNode = ValueNodeType | OperatorNodeType | ResultNodeType;

const functions: Record<Operator, (a: number, b: number) => number> = {
  '+': (a, b) => a + b,
  '-': (a, b) => a - b,
  '*': (a, b) => a * b,
  '/': (a, b) => a / b,
};

/** A number. */
@Component({
  selector: 'app-value-node',
  imports: [Handle],
  template: `
    <label class="nodrag"
      >Value <input #field type="number" [value]="data().value" (input)="write(field.value)"
    /></label>
    <wl-handle type="source" position="right" [connectable]="false" />
  `,
  host: { class: 'card' },
})
export class ValueNode {
  readonly id = input.required<string>();
  readonly data = input.required<ValueNodeType['data']>();

  private readonly flow = injectFlow<MathNode>();

  protected write(value: string): void {
    this.flow.updateNodeData(this.id(), { value: Number(value) });
  }
}

/** One of four operations on the two values connected to it. */
@Component({
  selector: 'app-operator-node',
  imports: [Handle],
  template: `
    <div>Operator</div>
    <div class="nodrag">
      @for (operator of operators; track operator) {
        <button type="button" [attr.aria-pressed]="data().operator === operator" (click)="choose(operator)">
          {{ operator }}
        </button>
      }
    </div>
    <wl-handle type="source" position="right" [connectable]="false" />
    <wl-handle type="target" id="target-a" position="left" style="top: 30%" [connectable]="false" />
    <wl-handle type="target" id="target-b" position="left" style="top: 70%" [connectable]="false" />
  `,
  host: { class: 'card' },
})
export class OperatorNode {
  readonly id = input.required<string>();
  readonly data = input.required<OperatorNodeType['data']>();

  private readonly flow = injectFlow<MathNode>();
  protected readonly operators: readonly Operator[] = ['+', '-', '*', '/'];

  protected choose(operator: Operator): void {
    this.flow.updateNodeData(this.id(), { operator });
  }
}

/**
 * Walks the graph backwards: the operator connected to this node, and the values connected to the operator,
 * with `injectNodeConnections()` and `injectNodesData()`.
 */
@Component({
  selector: 'app-result-of-node',
  imports: [Handle],
  template: `
    <output>{{ values().join(' ' + (operator() ?? '?') + ' ') }} = {{ result() }}</output>
    <wl-handle type="target" position="left" [connectable]="false" />
  `,
  host: { class: 'card' },
})
export class ResultNode {
  private readonly incoming = injectNodeConnections({ handleType: 'target' });
  private readonly operatorId = computed(() => this.incoming()[0]?.source ?? '');
  private readonly operands = injectNodeConnections({ handleType: 'target', id: this.operatorId });

  private readonly operatorData = injectNodesData<MathNode>(this.operatorId);
  private readonly operandData = injectNodesData<MathNode>(
    computed(() =>
      [...this.operands()]
        .sort((a, b) => (a.targetHandle ?? '').localeCompare(b.targetHandle ?? ''))
        .map(({ source }) => source),
    ),
  );

  protected readonly operator = computed(() => {
    const node = this.operatorData();
    return node?.type === 'operator' ? node.data.operator : undefined;
  });
  protected readonly values = computed(() =>
    this.operandData().flatMap((node) => (node.type === 'value' ? [node.data.value] : [])),
  );
  protected readonly result = computed(() => {
    const operator = this.operator();
    const [a, b] = this.values();
    if (!operator || a === undefined || b === undefined) return 0;
    return Math.round(functions[operator](a, b) * 100) / 100;
  });
}
