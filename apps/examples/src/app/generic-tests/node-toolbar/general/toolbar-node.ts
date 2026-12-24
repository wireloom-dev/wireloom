import { Component } from '@angular/core';
import { Handle, injectNodeContext, type Align, type Node, type Position } from '@wireloom/core';
import { NodeToolbar } from '@wireloom/core/node-toolbar';

export type ToolbarNodeType = Node<
  { label: string; toolbarPosition: Position; toolbarAlign?: Align; toolbarVisible?: boolean },
  'ToolbarNode'
>;

@Component({
  selector: 'app-toolbar-node',
  imports: [Handle, NodeToolbar],
  template: `
    <wl-node-toolbar
      [isVisible]="data().toolbarVisible"
      [position]="data().toolbarPosition"
      [align]="data().toolbarAlign ?? 'center'"
    >
      <button type="button">delete</button>
      <button type="button">copy</button>
      <button type="button">expand</button>
    </wl-node-toolbar>
    <div>{{ data().label }}</div>
    <wl-handle type="target" position="left" />
    <wl-handle type="source" position="right" />
  `,
})
export class ToolbarNode {
  protected readonly data = injectNodeContext<ToolbarNodeType>().data;
}
