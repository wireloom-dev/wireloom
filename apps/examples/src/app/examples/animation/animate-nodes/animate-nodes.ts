import { Component, ViewEncapsulation, signal } from '@angular/core';
import { FlowProvider, Panel, Wireloom, injectFlow, type Edge, type Node, type XYPosition } from '@wireloom/core';
import { easeBackOut, easeCubicOut, injectNodeAnimation } from '@wireloom/plugins/animation';
import { WlHistory, injectHistory } from '@wireloom/plugins/history';

const column: readonly XYPosition[] = [
  { x: 0, y: 0 },
  { x: 0, y: 100 },
  { x: 0, y: 200 },
  { x: 0, y: 300 },
];
const zigzag: readonly XYPosition[] = [
  { x: -200, y: 0 },
  { x: 200, y: 100 },
  { x: -200, y: 200 },
  { x: 200, y: 300 },
];

@Component({
  selector: 'app-animation-buttons',
  imports: [Panel],
  template: `
    <wl-panel position="top-left" class="buttons">
      <button type="button" (click)="arrange(zigzag)">zigzag</button>
      <button type="button" (click)="arrange(column)">column</button>
      <button type="button" [disabled]="!animation.running()" (click)="animation.cancel()">cancel</button>
      <button type="button" [disabled]="!history.canUndo()" (click)="history.undo()">undo</button>
      <button type="button" (click)="zoom()">zoom</button>
    </wl-panel>
  `,
  encapsulation: ViewEncapsulation.None,
})
export class AnimationButtons {
  private readonly flow = injectFlow();
  protected readonly animation = injectNodeAnimation();
  protected readonly history = injectHistory();
  protected readonly column = column;
  protected readonly zigzag = zigzag;

  protected arrange(places: readonly XYPosition[]): void {
    const targets = places.map((position, index) => ({ id: String(index + 1), position }));
    void this.animation.animateNodes(targets, { duration: 600, ease: easeBackOut });
  }

  /** The easings are the ones of the viewport too. */
  protected zoom(): void {
    const duration = this.animation.reducedMotion() ? 0 : 400;
    void this.flow.zoomTo(this.flow.getZoom() < 1 ? 1.2 : 0.6, { duration, ease: easeCubicOut });
  }
}

/** Nodes that travel between two arrangements. Each journey is one undo step. */
@Component({
  selector: 'app-animate-nodes',
  imports: [AnimationButtons, FlowProvider, WlHistory, Wireloom],
  template: `
    <div class="animation-page">
      <wl-flow-provider wlHistory>
        <wire-loom [(nodes)]="nodes" [(edges)]="edges" fitView [fitViewOptions]="{ padding: 1 }">
          <app-animation-buttons />
        </wire-loom>
      </wl-flow-provider>
    </div>
  `,
  styleUrl: '../animation.css',
  encapsulation: ViewEncapsulation.None,
})
export default class AnimateNodes {
  protected readonly nodes = signal<Node[]>(
    column.map((position, index) => ({
      id: String(index + 1),
      position,
      data: { label: `Step ${String(index + 1)}` },
    })),
  );
  protected readonly edges = signal<Edge[]>(
    ['1', '2', '3'].map((source, index) => ({ id: `e${source}`, source, target: String(index + 2) })),
  );
}
