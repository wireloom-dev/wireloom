import { afterNextRender, Component, DestroyRef, inject, Injector, input, isDevMode, signal } from '@angular/core';
import { graphCommands, patchCommand } from '../flow/commands';
import { FlowRuntime, type FlowDoc } from '../flow/store';
import type { FlowTools } from '../tools/contract';
import { createFlowTools, type ConfirmRequest } from '../tools/flow-tools';
import { angularBinding, directBinding } from '../webmcp/bindings';
import { exposeToWebMcp, type WebMcpReport } from '../webmcp/expose';

export const INITIAL: Pick<FlowDoc, 'nodes' | 'edges'> = {
  nodes: [
    { id: 'a', type: 'input', position: { x: 20, y: 20 }, data: { label: 'Start' } },
    { id: 'b', position: { x: 20, y: 120 }, data: { label: 'Review' } },
  ],
  edges: [{ id: 'ab', source: 'a', target: 'b' }],
};

@Component({
  selector: 'spike-flow',
  host: { '[attr.data-flow]': 'flowId()' },
  template: `
    <div style="position: relative; height: 260px; width: 420px; border: 1px solid #999">
      <svg width="420" height="260" style="position: absolute">
        @for (edge of runtime.document().edges; track edge.id) {
          <line
            [attr.data-edge]="edge.id"
            [attr.x1]="centre(edge.source).x"
            [attr.y1]="centre(edge.source).y"
            [attr.x2]="centre(edge.target).x"
            [attr.y2]="centre(edge.target).y"
            stroke="#333"
          />
        }
      </svg>
      @for (node of runtime.document().nodes; track node.id) {
        <div
          [attr.data-node]="node.id"
          style="position: absolute; width: 100px; border: 1px solid #333; background: #fff"
          [style.left.px]="node.position.x"
          [style.top.px]="node.position.y"
        >
          {{ node.data['label'] }}
        </div>
      }
    </div>
    <output data-testid="status">{{ status() }}</output>
    <output data-testid="log">{{ runtime.log.length && runtime.document() && lastTransaction() }}</output>
    @if (pending(); as request) {
      <p data-testid="confirm">
        {{ request.tool.name }}?
        <button type="button" (click)="answer(true)">Allow</button>
        <button type="button" (click)="answer(false)">Cancel</button>
      </p>
    }
    <ul data-testid="diagnostics">
      @for (entry of diagnostics(); track $index) {
        <li>{{ entry.code }} {{ entry.message }}</li>
      }
    </ul>
  `,
})
export class SpikeFlow {
  readonly flowId = input.required<string>();
  readonly prefix = input('');
  readonly binding = input<'direct' | 'angular'>('direct');

  protected readonly runtime = new FlowRuntime(INITIAL);
  protected readonly status = signal('server');
  protected readonly pending = signal<ConfirmRequest | null>(null);
  protected readonly diagnostics = signal<readonly WebMcpReport[]>([]);
  private settle: (yes: boolean) => void = () => undefined;

  constructor() {
    const injector = inject(Injector);
    inject(DestroyRef).onDestroy(() => this.runtime.destroy());
    afterNextRender(async () => {
      this.status.set('registering');
      const tools = this.createTools();
      const binding = this.binding() === 'angular' ? angularBinding : directBinding;
      const count = await exposeToWebMcp(tools, binding, injector, (entry) => {
        this.diagnostics.update((all) => [...all, entry]);
        if (isDevMode()) console.info(entry.message);
      });
      if (!this.runtime.destroyed.aborted) this.status.set(`ready ${count}`);
    });
  }

  private createTools(): FlowTools {
    const newId = (prefix: string) => this.runtime.newId(prefix, this.runtime.peek().nodes);
    return createFlowTools(this.runtime, [...graphCommands(newId), patchCommand(newId)], {
      prefix: this.prefix(),
      expose: ['graph.describe', 'graph.getNodes', 'graph.addNodes', 'graph.addEdges', 'graph.remove'],
      confirm: (request) =>
        new Promise<boolean>((resolve) => {
          this.settle = resolve;
          this.pending.set(request);
        }),
    });
  }

  protected answer(yes: boolean): void {
    this.pending.set(null);
    this.settle(yes);
  }

  protected lastTransaction(): string {
    const last = this.runtime.log.at(-1);
    return last ? `${this.runtime.log.length} ${last.origin} ${last.label}` : '';
  }

  protected centre(id: string): { x: number; y: number } {
    const node = this.runtime.document().nodes.find((n) => n.id === id);
    return { x: (node?.position.x ?? 0) + 50, y: (node?.position.y ?? 0) + 10 };
  }
}
