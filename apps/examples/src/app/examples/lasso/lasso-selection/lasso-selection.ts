import { Component, ViewEncapsulation, signal } from '@angular/core';
import { Panel, SelectionMode, Wireloom, type Edge, type Node } from '@wireloom/core';
import { Background } from '@wireloom/core/background';
import { WlHistory } from '@wireloom/plugins/history';
import { WlFreehand, WlLasso, freehandNodeTypes } from '@wireloom/plugins/lasso';

type Tool = 'move' | 'lasso' | 'pen';

/**
 * A lasso and a pen. With the lasso a drag on the canvas draws around nodes and selects them, and Shift still
 * draws the rectangle. With the pen a drag draws a stroke, which is a node: it moves, is deleted and is undone
 * like any other.
 */
@Component({
  selector: 'app-lasso-selection',
  imports: [Background, Panel, WlFreehand, WlHistory, WlLasso, Wireloom],
  template: `
    <wire-loom
      #history="wlHistory"
      wlHistory
      [wlLasso]="tool() === 'lasso'"
      lassoMode="complement"
      [wlFreehand]="tool() === 'pen'"
      freehandColor="#c2255c"
      [selectionMode]="partial() ? modes.Partial : modes.Full"
      fitView
      [fitViewOptions]="{ maxZoom: 1, padding: 0.4 }"
      [nodeTypes]="nodeTypes"
      [(nodes)]="nodes"
      [(edges)]="edges"
    >
      <wl-background />
      <wl-panel position="top-left">
        @for (each of tools; track each) {
          <button type="button" [attr.aria-pressed]="tool() === each" (click)="tool.set(each)">{{ each }}</button>
        }
        <button type="button" [attr.aria-pressed]="partial()" (click)="partial.set(!partial())">touch selects</button>
        <button type="button" [disabled]="!history.canUndo()" (click)="history.undo()">undo</button>
      </wl-panel>
    </wire-loom>
  `,
  styles: `
    app-lasso-selection wl-panel {
      display: flex;
      flex-wrap: wrap;
      gap: 4px;
    }
    app-lasso-selection [aria-pressed='true'] {
      font-weight: 700;
    }
  `,
  encapsulation: ViewEncapsulation.None,
})
export default class LassoSelection {
  protected readonly modes = SelectionMode;
  protected readonly nodeTypes = freehandNodeTypes;
  protected readonly tools: readonly Tool[] = ['move', 'lasso', 'pen'];
  protected readonly tool = signal<Tool>('lasso');
  protected readonly partial = signal(false);
  protected readonly nodes = signal<Node[]>(
    [
      [0, 0],
      [220, 0],
      [440, 0],
      [220, 160],
    ].map(([x = 0, y = 0], index) => ({
      id: String(index + 1),
      data: { label: `Step ${String(index + 1)}` },
      position: { x, y },
    })),
  );
  protected readonly edges = signal<Edge[]>([{ id: '1-4', source: '1', target: '4' }]);
}
