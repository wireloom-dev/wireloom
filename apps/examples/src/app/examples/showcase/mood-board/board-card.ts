import { Component, input } from '@angular/core';
import { WlNoDrag, WlNoKey, injectFlow, type Node } from '@wireloom/core';
import { NodeResizer } from '@wireloom/core/node-resizer';
import { NodeToolbar } from '@wireloom/core/node-toolbar';

export type CardNode = Node<{ dye: string; text?: string }, 'card'>;

export const DYES = [
  { name: 'Amber', color: '#ffb84d' },
  { name: 'Coral', color: '#ff6b4f' },
  { name: 'Rose', color: '#ff8db1' },
  { name: 'Iris', color: '#a58bff' },
  { name: 'Sea', color: '#35cfc9' },
];

/** A card you can write on, resize at its edges, and dye with the toolbar above it. */
@Component({
  selector: 'app-board-card',
  imports: [NodeResizer, NodeToolbar, WlNoDrag, WlNoKey],
  template: `
    <wl-node-resizer [isVisible]="selected()" [minWidth]="120" [minHeight]="90" />
    <wl-node-toolbar position="top" [offset]="14">
      <div class="bar">
        @for (dye of dyes; track dye.color) {
          <button
            type="button"
            class="dye"
            [style.--dye]="dye.color"
            [attr.aria-label]="dye.name"
            [attr.aria-pressed]="dye.color === data().dye"
            (click)="change({ dye: dye.color })"
          ></button>
        }
        <button type="button" (click)="copy()">Copy</button>
        <button type="button" (click)="remove()">Delete</button>
      </div>
    </wl-node-toolbar>
    <div class="board-card" [class.picture]="data().text === undefined" [style.--dye]="data().dye">
      @if (data().text !== undefined) {
        <textarea
          #text
          aria-label="Note"
          wlNoDrag
          wlNoKey
          [value]="data().text"
          (change)="change({ text: text.value })"
        ></textarea>
      }
    </div>
  `,
})
export class BoardCard {
  readonly id = input.required<string>();
  readonly data = input.required<CardNode['data']>();
  readonly selected = input(false);

  protected readonly dyes = DYES;
  private readonly flow = injectFlow<CardNode>();

  protected change(data: Partial<CardNode['data']>): void {
    this.flow.updateNodeData(this.id(), data);
  }

  protected copy(): void {
    const node = this.flow.getNode(this.id());
    if (!node) return;
    const position = { x: node.position.x + 30, y: node.position.y + 30 };
    this.flow.addNodes({ ...node, id: crypto.randomUUID(), position, selected: false });
  }

  protected remove(): void {
    void this.flow.deleteElements({ nodes: [{ id: this.id() }] });
  }
}
