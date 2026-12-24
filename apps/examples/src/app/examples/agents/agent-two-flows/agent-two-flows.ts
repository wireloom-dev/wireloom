import { Component, signal } from '@angular/core';
import type { Node } from '@wireloom/core';
import { Board, DoneTools, PlanTools } from './board';

/**
 * Two flows on one page, both open to an agent. A browser takes the name of a tool only once, so each flow has a
 * `prefix`: the agent sees `plan_graph_addNodes` and `done_graph_addNodes`, and knows which board it edits.
 */
@Component({
  selector: 'app-agent-two-flows',
  imports: [Board, DoneTools, PlanTools],
  template: `
    <app-board appPlanTools name="plan" [(nodes)]="plan" />
    <app-board appDoneTools name="done" [(nodes)]="done" />
  `,
  styles: `
    :host {
      display: grid;
      grid-template-columns: 1fr 1fr;
      height: 100%;
    }
    app-board + app-board {
      border-left: 1px solid #ccc;
    }
  `,
})
export default class AgentTwoFlows {
  protected readonly plan = signal<Node[]>([
    { id: 'write', data: { label: 'Write' }, position: { x: 0, y: 0 } },
    { id: 'review', data: { label: 'Review' }, position: { x: 0, y: 100 } },
  ]);
  protected readonly done = signal<Node[]>([{ id: 'idea', data: { label: 'Idea' }, position: { x: 0, y: 0 } }]);
}
