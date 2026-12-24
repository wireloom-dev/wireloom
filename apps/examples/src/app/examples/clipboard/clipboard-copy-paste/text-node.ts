import { Component, input } from '@angular/core';
import { Handle, injectFlow, type Node } from '@wireloom/core';

/** A node with a text field. In the field the keys of the clipboard belong to the browser. */
@Component({
  selector: 'app-text-node',
  imports: [Handle],
  template: `
    <wl-handle type="target" position="left" />
    <input
      #field
      class="nodrag"
      [attr.aria-label]="'Text of ' + id()"
      [value]="data().text"
      (input)="write(field.value)"
    />
    <wl-handle type="source" position="right" />
  `,
  host: { class: 'text-card' },
})
export class TextNode {
  readonly id = input.required<string>();
  readonly data = input.required<{ text: string }>();
  private readonly flow = injectFlow<Node<{ text: string }>>();

  protected write(text: string): void {
    this.flow.updateNodeData(this.id(), { text });
  }
}
