import { Component, computed, input, signal } from '@angular/core';
import { Handle, WlNoDrag, WlNoKey, injectFlow, injectOnViewportChange, type Node } from '@wireloom/core';

export type ColorSelectorNodeType = Node<{ color: string }, 'selectorNode'>;

/**
 * A node with a form field and two source handles. It declares the node properties it needs as inputs, and
 * writes its own data through `injectFlow()`.
 */
@Component({
  selector: 'app-color-selector-node',
  imports: [Handle, WlNoDrag, WlNoKey],
  template: `
    <wl-handle type="target" position="left" />
    <div>
      Custom Color Picker Node: <strong>{{ data().color }}</strong>
    </div>
    <input
      #picker
      wlNoDrag
      wlNoKey
      type="color"
      aria-label="Background color"
      [value]="data().color"
      (input)="pick(picker.value)"
    />
    <small>{{ moved() }}</small>
    <wl-handle type="source" position="right" id="a" style="top: 10px" [connectable]="isConnectable()" />
    <wl-handle type="source" position="right" id="b" style="top: auto; bottom: 10px" [connectable]="isConnectable()" />
  `,
  styles: `
    app-color-selector-node {
      display: block;
    }
    app-color-selector-node small {
      display: block;
    }
  `,
})
export class ColorSelectorNode {
  readonly id = input.required<string>();
  readonly data = input.required<ColorSelectorNodeType['data']>();
  readonly isConnectable = input(true);

  private readonly flow = injectFlow<ColorSelectorNodeType>();
  private readonly zoom = signal<number | undefined>(undefined);
  protected readonly moved = computed(() => {
    const zoom = this.zoom();
    return zoom === undefined ? '' : `The view was moved, zoom ${zoom.toFixed(2)}`;
  });

  constructor() {
    injectOnViewportChange({
      onEnd: ({ zoom }) => {
        this.zoom.set(zoom);
      },
    });
  }

  protected pick(color: string): void {
    this.flow.updateNodeData(this.id(), { color });
  }
}
