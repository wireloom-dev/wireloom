import { Component, computed, signal } from '@angular/core';
import {
  Panel,
  Wireloom,
  injectFlowCommands,
  injectNodes,
  injectViewport,
  type Node,
} from '@wireloom/core';

/** A child of the flow: the inject functions find the flow around it. */
@Component({
  selector: 'app-selection-panel',
  template: `
    <output>{{ selected() }} selected, zoom {{ zoom() }}</output>
    <button type="button" [disabled]="!canClear()" (click)="clear()">Clear selection</button>
  `,
})
export class SelectionPanel {
  private readonly nodes = injectNodes();
  private readonly viewport = injectViewport();
  private readonly commands = injectFlowCommands();

  protected readonly selected = computed(() => this.nodes().filter((node) => node.selected).length);
  protected readonly zoom = computed(() => this.viewport().zoom.toFixed(2));
  protected readonly canClear = this.commands.canExecute('selection.clear');

  protected clear(): void {
    void this.commands.execute('selection.clear');
  }
}

@Component({
  selector: 'app-inspected-editor',
  imports: [Panel, SelectionPanel, Wireloom],
  template: `
    <wire-loom [(nodes)]="nodes">
      <wl-panel position="top-right"><app-selection-panel /></wl-panel>
    </wire-loom>
  `,
})
export class InspectedEditor {
  protected readonly nodes = signal<Node[]>([{ id: 'a', position: { x: 0, y: 0 }, data: { label: 'A' } }]);
}
