import { Component, computed, signal } from '@angular/core';
import { Handle, Wireloom, injectNodeContext, type Node } from '@wireloom/core';

/** Reads what it needs from the context: it runs again only when that changes. */
@Component({
  selector: 'app-cell-node',
  imports: [Handle],
  template: `
    <wl-handle type="target" position="top" />
    {{ label() }}
    <wl-handle type="source" position="bottom" />
  `,
})
export class CellNode {
  private readonly node = injectNodeContext<Node<{ label: string }>>();

  protected readonly label = computed(() => this.node.data().label);
}

@Component({
  selector: 'app-large-flow',
  imports: [Wireloom],
  template: `<wire-loom [(nodes)]="nodes" [nodeTypes]="nodeTypes" onlyRenderVisibleElements [minZoom]="0.1" />`,
})
export class LargeFlow {
  // Keep this object the same: a new one makes the flow draw its nodes again.
  protected readonly nodeTypes = { cell: CellNode };
  protected readonly nodes = signal<Node<{ label: string }>[]>(
    Array.from({ length: 2000 }, (_, index) => ({
      id: String(index),
      type: 'cell',
      position: { x: (index % 40) * 200, y: Math.floor(index / 40) * 120 },
      data: { label: `Cell ${String(index)}` },
      initialWidth: 150,
      initialHeight: 40,
    })),
  );
}
