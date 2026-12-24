import { Component, ViewEncapsulation, signal } from '@angular/core';
import { Wireloom, Panel, type Edge, type Node, type ZIndexMode } from '@wireloom/core';
import { Background } from '@wireloom/core/background';
import { Controls } from '@wireloom/core/controls';
import { MiniMap } from '@wireloom/core/minimap';

const at = (id: string, x: number, y: number, more: Partial<Node> = {}): Node => ({
  id,
  position: { x, y },
  data: { label: id },
  sourcePosition: 'right',
  targetPosition: 'left',
  ...more,
});

const group = { width: 200, height: 200 };

/**
 * `zIndexMode` decides what is stacked above what. Choose a mode, then drag or select a parent or a child
 * over another group.
 */
@Component({
  selector: 'app-nodes-z-index-mode',
  imports: [Background, Controls, MiniMap, Panel, Wireloom],
  template: `
    <div class="nodes">
      <wire-loom fitView [(nodes)]="nodes" [(edges)]="edges" [zIndexMode]="mode()">
        <wl-minimap />
        <wl-background />
        <wl-controls />
        <wl-panel position="top-right">
          <select #choice aria-label="zIndexMode" (change)="choose(choice.value)">
            @for (option of modes; track option) {
              <option [value]="option" [selected]="option === mode()">{{ option }}</option>
            }
          </select>
        </wl-panel>
      </wire-loom>
    </div>
  `,
  styleUrl: '../nodes.css',
  encapsulation: ViewEncapsulation.None,
})
export default class ZIndexModeExample {
  protected readonly modes: readonly ZIndexMode[] = ['manual', 'basic', 'auto'];
  protected readonly mode = signal<ZIndexMode>('auto');

  protected readonly nodes = signal<Node[]>([
    at('A', 0, 150, { type: 'input' }),
    at('B', 250, 0),
    at('C', 250, 150),
    at('D', 0, 300, group),
    at('E', 10, 10, { parentId: 'D' }),
    at('F', 250, 300, group),
    at('G', 10, 10, { parentId: 'F' }),
    at('H', 500, 300, group),
    at('I', 10, 10, { parentId: 'H' }),
  ]);
  protected readonly edges = signal<Edge[]>([
    { id: 'A-B', source: 'A', target: 'B' },
    { id: 'A-C', source: 'A', target: 'C' },
  ]);

  protected choose(value: string): void {
    this.mode.set(this.modes.find((mode) => mode === value) ?? 'auto');
  }
}
