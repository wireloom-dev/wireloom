import { Component, ViewEncapsulation, signal } from '@angular/core';
import { Wireloom, Panel, type Edge, type Node } from '@wireloom/core';
import { SelectionLogger } from './selection-logger';

/**
 * The hook `useOnSelectionChange()` is `injectOnSelectionChange()`. Two loggers listen; the second one can be
 * removed, which ends its subscription.
 */
@Component({
  selector: 'app-composition-use-on-selection-change',
  imports: [Panel, SelectionLogger, Wireloom],
  template: `
    <div class="composition">
      <wire-loom [(nodes)]="nodes" [(edges)]="edges" [elementsSelectable]="selectable()">
        <wl-panel position="top-left" class="sheet">
          <button type="button" (click)="second.set(!second())">{{ second() ? 'Disable' : 'Enable' }} Logger 2</button>
          <button type="button" (click)="selectable.set(!selectable())">toggle selectable</button>
          <app-selection-logger name="Logger 1" />
          @if (second()) {
            <app-selection-logger name="Logger 2" />
          }
        </wl-panel>
      </wire-loom>
    </div>
  `,
  styleUrl: '../composition.css',
  encapsulation: ViewEncapsulation.None,
})
export default class UseOnSelectionChange {
  protected readonly second = signal(true);
  protected readonly selectable = signal(true);
  protected readonly nodes = signal<Node[]>([
    { id: '1', data: { label: 'Node 1' }, position: { x: 250, y: 5 } },
    { id: '2', data: { label: 'Node 2' }, position: { x: 250, y: 100 } },
  ]);
  protected readonly edges = signal<Edge[]>([{ id: 'e1-2', source: '1', target: '2' }]);
}
