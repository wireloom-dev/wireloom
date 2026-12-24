import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { injectFlowTools } from '@wireloom/primitives/agent-tools';

/** What the assistant says and calls, one after the other. A model would decide this from the answers. */
const script: readonly { readonly says: string; readonly tool: string; readonly input: object }[] = [
  { says: 'I look at what is there.', tool: 'graph_describe', input: {} },
  {
    says: 'I add the steps of a release.',
    tool: 'graph_addNodes',
    input: {
      nodes: ['Write', 'Review', 'Release'].map((label) => ({ id: label.toLowerCase(), data: { label } })),
    },
  },
  {
    says: 'I connect them.',
    tool: 'graph_addEdges',
    input: {
      edges: [
        { source: 'idea', target: 'write' },
        { source: 'write', target: 'review' },
        { source: 'review', target: 'release' },
      ],
    },
  },
  {
    says: 'I put them below each other.',
    tool: 'graph_moveNodes',
    input: {
      nodes: ['write', 'review', 'release'].map((id, index) => ({ id, x: 0, y: (index + 1) * 100 })),
    },
  },
  { says: 'I show you all of it.', tool: 'viewport_fitView', input: { padding: 0.2 } },
];

/** Plays a script of tool calls in the flow around it, as an AI agent would send them. */
@Component({
  selector: 'app-scripted-assistant',
  template: `
    <button type="button" [disabled]="busy() || !next()" (click)="step()">Next step</button>
    <button type="button" [disabled]="busy() || !next()" (click)="play()">Play</button>
    <ol aria-live="polite">
      @for (line of lines(); track $index) {
        <li>
          {{ line.says }} <code>{{ line.tool }}</code> {{ line.ok ? 'worked' : 'was refused' }}
        </li>
      }
    </ol>
  `,
  styles: `
    :host {
      display: block;
      width: 260px;
      font-size: 12px;
    }
  `,
})
export class ScriptedAssistant {
  private readonly tools = injectFlowTools();
  private readonly destroyRef = inject(DestroyRef);
  protected readonly lines = signal<readonly { says: string; tool: string; ok: boolean }[]>([]);
  protected readonly next = computed(() => script[this.lines().length]);
  protected readonly busy = signal(false);

  protected async step(): Promise<void> {
    const next = this.next();
    if (!next) return;
    const { says, tool, input } = next;
    const { ok } = await this.tools.call(tool, input);
    this.lines.update((lines) => [...lines, { says, tool, ok }]);
  }

  protected async play(): Promise<void> {
    this.busy.set(true);
    while (this.next() && !this.destroyRef.destroyed) {
      await this.step();
      await new Promise((resolve) => setTimeout(resolve, 600));
    }
    this.busy.set(false);
  }
}
