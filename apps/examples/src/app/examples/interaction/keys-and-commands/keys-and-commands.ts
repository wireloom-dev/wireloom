import { Component, computed, signal } from '@angular/core';
import {
  Panel,
  Wireloom,
  injectFlow,
  provideFlow,
  provideFlowCommand,
  provideWireloom,
  withKeymap,
} from '@wireloom/core';
import { toggleDone, type Task } from './toggle-done';

/**
 * A command added with `provideFlowCommand()` and keys bound with `withKeymap()`: D marks the selected tasks as
 * done, Mod+A selects all, and X deletes where Backspace did before. The button runs the same command.
 */
@Component({
  selector: 'app-keys-and-commands',
  imports: [Panel, Wireloom],
  providers: [
    provideWireloom(
      withKeymap({
        d: 'tasks.toggleDone',
        x: 'selection.delete',
        'Mod+a': 'selection.selectAll',
        Backspace: null,
      }),
    ),
    provideFlowCommand(toggleDone),
    provideFlow(),
  ],
  template: `
    <wire-loom [(nodes)]="nodes" fitView [fitViewOptions]="{ maxZoom: 1 }">
      <wl-panel position="top-left">
        <button type="button" [disabled]="nothingSelected()" (click)="run()">Toggle done (D)</button>
        <output>{{ done() }} of {{ nodes().length }} done</output>
      </wl-panel>
    </wire-loom>
  `,
  styles: `
    output {
      display: block;
    }
    wire-loom ::ng-deep .angular-flow__node.done {
      text-decoration: line-through;
      background: #c8e6c9;
      color: #111;
    }
  `,
})
export default class KeysAndCommands {
  private readonly flow = injectFlow<Task>();

  protected readonly nodes = signal<Task[]>(
    ['Plan', 'Build', 'Test'].map((label, index) => ({
      id: label.toLowerCase(),
      data: { label, done: false },
      position: { x: index * 200, y: 0 },
    })),
  );
  protected readonly nothingSelected = computed(() => this.nodes().every(({ selected }) => !selected));
  protected readonly done = computed(() => this.nodes().filter(({ data }) => data.done).length);

  protected run(): void {
    void this.flow.commands.execute('tasks.toggleDone');
  }
}
