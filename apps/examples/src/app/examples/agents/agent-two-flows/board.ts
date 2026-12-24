import { Component, Directive, input, model } from '@angular/core';
import { Panel, Wireloom, provideWireloom, type Node } from '@wireloom/core';
import { withAgentTools } from '@wireloom/primitives/agent-tools';
import { withWebMcp } from '@wireloom/primitives/webmcp';
import { ToolNames } from './tool-names';

const expose = ['graph.describe', 'graph.addNodes'];

/** Puts `plan_` before the names of the tools of a board. */
@Directive({
  selector: 'app-board[appPlanTools]',
  providers: [provideWireloom(withAgentTools({ prefix: 'plan_', expose }), withWebMcp())],
})
export class PlanTools {}

/** Puts `done_` before the names of the tools of a board. */
@Directive({
  selector: 'app-board[appDoneTools]',
  providers: [provideWireloom(withAgentTools({ prefix: 'done_', expose }), withWebMcp())],
})
export class DoneTools {}

/** A flow, and the names of its tools. */
@Component({
  selector: 'app-board',
  imports: [Panel, ToolNames, Wireloom],
  template: `
    <wire-loom [id]="name()" [(nodes)]="nodes" fitView [fitViewOptions]="{ maxZoom: 1 }">
      <wl-panel position="top-left"><app-tool-names /></wl-panel>
    </wire-loom>
  `,
})
export class Board {
  readonly name = input.required<string>();
  readonly nodes = model.required<Node[]>();
}
