import { Component, InjectionToken, inject, signal } from '@angular/core';
import { Panel, Wireloom, provideWireloom, type Edge, type Node } from '@wireloom/core';
import { injectAgUi, type AgUiEvent, type AgUiToolMessage } from '@wireloom/plugins/ag-ui';
import { withAgentTools } from '@wireloom/primitives/agent-tools';

/** Your connection to the agent: it sends the input of a run and gives the events of the answer. */
export const AGENT = new InjectionToken<(input: object) => AsyncIterable<AgUiEvent>>('agent');

@Component({
  selector: 'app-copilot',
  template: `<button type="button" (click)="ask('Add a review step')">Add a review step</button>`,
})
export class Copilot {
  private readonly agUi = injectAgUi();
  private readonly agent = inject(AGENT);

  protected async ask(content: string): Promise<void> {
    const messages: object[] = [{ id: crypto.randomUUID(), role: 'user', content }];
    let answers: readonly AgUiToolMessage[];
    do {
      const { tools, context, state } = this.agUi;
      const input = { messages, tools: tools(), context: context(), state: state() };
      const handled: Promise<readonly AgUiToolMessage[]>[] = [];
      // Not awaited one by one: a call that waits for the user must not hold up the stream.
      for await (const event of this.agent(input)) handled.push(this.agUi.handle(event));
      answers = (await Promise.all(handled)).flat();
      messages.push(...answers);
    } while (answers.length > 0);
  }
}

@Component({
  selector: 'app-editor-with-copilot',
  imports: [Copilot, Panel, Wireloom],
  providers: [provideWireloom(withAgentTools({ confirm: ({ title }) => confirm(`Allow the agent to: ${title ?? ''}?`) }))],
  template: `
    <wire-loom [(nodes)]="nodes" [(edges)]="edges">
      <wl-panel position="top-left"><app-copilot /></wl-panel>
    </wire-loom>
  `,
})
export class EditorWithCopilot {
  protected readonly nodes = signal<Node[]>([{ id: 'write', position: { x: 0, y: 0 }, data: { label: 'Write' } }]);
  protected readonly edges = signal<Edge[]>([]);
}
