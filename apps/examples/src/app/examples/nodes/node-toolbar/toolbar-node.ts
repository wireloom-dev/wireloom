import { Component, input } from '@angular/core';
import { Handle, injectFlow, type Align, type Position } from '@wireloom/core';
import { NodeToolbar } from '@wireloom/core/node-toolbar';

export interface ToolbarData {
  readonly [key: string]: unknown;
  readonly label: string;
  readonly position: Position;
  readonly align?: Align;
  readonly visible?: boolean;
}

/** A node with a `<wl-node-toolbar>`. Without `isVisible` the toolbar shows when the node is the selected one. */
@Component({
  selector: 'app-toolbar-node',
  imports: [Handle, NodeToolbar],
  template: `
    <wl-node-toolbar [isVisible]="data().visible" [position]="data().position" [align]="data().align ?? 'center'">
      <button type="button" (click)="remove()">delete</button>
      <button type="button" (click)="copy()">copy</button>
      <button type="button" (click)="expand()">expand</button>
    </wl-node-toolbar>
    <div>{{ data().label }}</div>
    <wl-handle type="target" position="left" />
    <wl-handle type="source" position="right" />
  `,
})
export class ToolbarNode {
  readonly id = input.required<string>();
  readonly data = input.required<ToolbarData>();

  private readonly flow = injectFlow();

  protected remove(): void {
    void this.flow.deleteElements({ nodes: [{ id: this.id() }] });
  }

  protected copy(): void {
    const node = this.flow.getNode(this.id());
    if (!node) return;
    const position = { x: node.position.x + 40, y: node.position.y + 40 };
    this.flow.addNodes({ ...node, id: crypto.randomUUID(), position, selected: false });
  }

  protected expand(): void {
    this.flow.updateNode(this.id(), { style: { width: 220 } });
  }
}
