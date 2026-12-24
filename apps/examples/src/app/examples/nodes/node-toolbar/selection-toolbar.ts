import { Component, computed, signal } from '@angular/core';
import { injectNodes } from '@wireloom/core';
import { NodeToolbar } from '@wireloom/core/node-toolbar';

/** One toolbar for several nodes: `[nodeId]` takes a list of ids. */
@Component({
  selector: 'app-selection-toolbar',
  imports: [NodeToolbar],
  template: `
    <wl-node-toolbar [nodeId]="selected()" [isVisible]="selected().length > 1">
      <button type="button" (click)="pressed.set(selected().length)">Selection action</button>
      @if (pressed()) {
        <output class="readout">{{ pressed() }} nodes</output>
      }
    </wl-node-toolbar>
  `,
})
export class SelectionToolbar {
  private readonly nodes = injectNodes();

  protected readonly selected = computed(() => this.nodes().flatMap((node) => (node.selected ? [node.id] : [])));
  protected readonly pressed = signal(0);
}
