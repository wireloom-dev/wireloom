import { Component, computed, signal } from '@angular/core';
import { Panel, Wireloom, provideWireloom, type Edge, type Node } from '@wireloom/core';
import { withAgentTools } from '@wireloom/primitives/agent-tools';
import { withWebMcp } from '@wireloom/primitives/webmcp';
import { History } from './history';

/** The question of an agent that waits. One page, one question. */
const question = signal<((yes: boolean) => void) | undefined>(undefined);

/** An editor that comes and goes, with undo. The graph is on the page as text, for the tests. */
@Component({
  selector: 'app-editor',
  imports: [History, Panel, Wireloom],
  providers: [
    provideWireloom(
      withAgentTools({
        confirm: () =>
          new Promise<boolean>((answer) => {
            question.set(answer);
          }),
      }),
      withWebMcp(),
    ),
  ],
  template: `
    <button type="button" (click)="isShown.set(!isShown())">Toggle</button>
    @if (question()) {
      <p id="question">May the agent do this? <button type="button" (click)="answer(true)">Yes</button></p>
    }
    <pre id="graph">{{ graph() }}</pre>
    @if (isShown()) {
      <wire-loom id="editor" [(nodes)]="nodes" [(edges)]="edges">
        <wl-panel position="top-right"><app-history /></wl-panel>
      </wire-loom>
    }
  `,
})
export default class Editor {
  protected readonly question = question.asReadonly();
  protected readonly isShown = signal(true);
  protected readonly nodes = signal<Node[]>([
    { id: 'a', data: { label: 'A' }, position: { x: 0, y: 0 }, width: 150, height: 40 },
    { id: 'b', data: { label: 'B' }, position: { x: 200, y: 0 }, width: 150, height: 40 },
  ]);
  protected readonly edges = signal<Edge[]>([{ id: 'a-b', source: 'a', target: 'b' }]);
  protected readonly graph = computed(() =>
    [
      ...this.nodes().map(({ id, position: { x, y } }) => `${id}@${String(x)},${String(y)}`),
      ...this.edges().map(({ source, target }) => `${source}>${target}`),
    ].join(' '),
  );

  protected answer(yes: boolean): void {
    question()?.(yes);
    question.set(undefined);
  }
}
