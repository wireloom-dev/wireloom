import { Component, signal } from '@angular/core';
import { injectFlowTools } from '@wireloom/primitives/agent-tools';

/** Asks for the same as an agent that tidies up: to delete the drafts. */
@Component({
  selector: 'app-cleanup-button',
  template: `
    <button type="button" (click)="run()">Let the assistant delete the drafts</button>
    <output>{{ answer() }}</output>
  `,
  styles: `
    output {
      display: block;
    }
  `,
})
export class CleanupButton {
  private readonly tools = injectFlowTools();
  protected readonly answer = signal('');

  protected async run(): Promise<void> {
    this.answer.set('The assistant waits for you.');
    const answer = await this.tools.call('graph_remove', { nodes: ['draft-1', 'draft-2'] });
    this.answer.set(answer.ok ? 'The drafts are gone.' : answer.error.message);
  }
}
