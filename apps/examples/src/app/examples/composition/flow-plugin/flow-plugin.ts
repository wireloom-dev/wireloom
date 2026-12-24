import { Component, ViewEncapsulation, signal } from '@angular/core';
import { Wireloom, Panel, type Edge, type Node } from '@wireloom/core';
import { Background } from '@wireloom/core/background';
import { HistoryButtons } from './history-buttons';
import { UndoRedo } from './undo-redo';

/**
 * A feature for a whole flow, written as a directive on it: undo and redo. Move, connect or delete, then take
 * it back with the buttons or with Control+Z. The flow does not know about the feature.
 */
@Component({
  selector: 'app-composition-flow-plugin',
  imports: [Background, HistoryButtons, Panel, UndoRedo, Wireloom],
  template: `
    <div class="composition">
      <wire-loom appUndoRedo fitView [(nodes)]="nodes" [(edges)]="edges">
        <wl-background />
        <wl-panel position="top-left" class="buttons"><app-history-buttons /></wl-panel>
      </wire-loom>
    </div>
  `,
  styleUrl: '../composition.css',
  encapsulation: ViewEncapsulation.None,
})
export default class FlowPlugin {
  protected readonly nodes = signal<Node[]>([
    { id: '1', type: 'input', data: { label: 'Node 1' }, position: { x: 250, y: 5 } },
    { id: '2', data: { label: 'Node 2' }, position: { x: 100, y: 100 } },
    { id: '3', data: { label: 'Node 3' }, position: { x: 400, y: 100 } },
  ]);
  protected readonly edges = signal<Edge[]>([{ id: 'e1-2', source: '1', target: '2' }]);
}
