import { Component, input } from '@angular/core';
import { Handle, injectFlow, type Node } from '@wireloom/core';

/** A note with a text field. In the field Ctrl+Z belongs to the browser. */
@Component({
  selector: 'app-note-node',
  imports: [Handle],
  template: `
    <wl-handle type="target" position="top" />
    <input
      #field
      class="nodrag"
      [attr.aria-label]="'Text of note ' + id()"
      [value]="data().text"
      (input)="rename(field.value)"
    />
    <wl-handle type="source" position="bottom" />
  `,
  host: { class: 'note' },
})
export class NoteNode {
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
