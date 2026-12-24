import { Component, declareExperimentalWebMcpTool, signal } from '@angular/core';
import { FormField, form } from '@angular/forms/signals';
import { Wireloom, provideWireloom, withCommands, type FlowErrorEvent, type Node } from '@wireloom/core';
import { withAgentTools } from '@wireloom/primitives/agent-tools';
import { withWebMcp } from '@wireloom/primitives/webmcp';

/** A command whose tool has the name of the tool below: `app_greet`. */
const greet = withCommands({
  id: 'app.greet',
  execute: () => 'from the flow',
  tool: { description: 'Greets from the flow.', inputSchema: { type: 'object' } },
});

/** A flow next to a tool of the application and a signal form, which Angular registers. */
@Component({
  selector: 'app-neighbours',
  imports: [FormField, Wireloom],
  providers: [provideWireloom(withAgentTools({ expose: ['graph.addNodes', 'app.greet'] }), withWebMcp(), greet)],
  template: `
    <form><input [formField]="ticket.title" aria-label="Title" /></form>
    <ul>
      @for (problem of problems(); track $index) {
        <li>{{ problem }}</li>
      }
    </ul>
    <wire-loom id="next-to-others" [(nodes)]="nodes" (flowError)="report($event)" />
  `,
})
export default class Neighbours {
  protected readonly nodes = signal<Node[]>([]);
  protected readonly problems = signal<string[]>([]);
  protected readonly ticket = form(signal({ title: '' }), {
    experimentalWebMcpTool: { name: 'ticket_submit', description: 'Submits a ticket with a title.' },
    submission: { action: () => Promise.resolve(undefined) },
  });

  constructor() {
    void declareExperimentalWebMcpTool({
      name: 'app_greet',
      description: 'Greets from the application.',
      inputSchema: { type: 'object' },
      execute: () => 'from the application',
    });
  }

  protected report({ code, message }: FlowErrorEvent): void {
    this.problems.update((problems) => [...problems, `${code}: ${message}`]);
  }
}
