import { Component, input } from '@angular/core';
import { injectFlow, type Node } from '@wireloom/core';

@Component({
  selector: 'app-task-node',
  template: `<input #field class="nodrag" aria-label="Title" [value]="data().text" (change)="rename(field.value)" />`,
})
export class TaskNode {
  readonly id = input.required<string>();
  readonly data = input.required<{ text: string }>();
  private readonly flow = injectFlow<Node<{ text: string }>>();

  protected rename(text: string): void {
    this.flow.transact(
      () => {
        this.flow.updateNodeData(this.id(), { text });
      },
      { origin: 'user', label: 'rename' },
    );
  }
}
