import { Component, ElementRef, afterNextRender, inject } from '@angular/core';
import { Panel, Wireloom, type Connection, type Edge } from '@wireloom/core';
import { BobbinView, ClothView, DraftView } from './loom-nodes';
import { ThreadEdge } from './thread-edge';
import { Weaving } from './weaving';

/** The loom: bobbins and a draft, threaded to a piece of cloth. It is an ordinary flow of the library. */
@Component({
  selector: 'app-loom',
  imports: [Panel, Wireloom],
  template: `
    <wire-loom
      id="loom"
      fitView
      edgesReconnectable
      [deleteKeyCode]="cutKeys"
      [fitViewOptions]="{ padding: { top: '8px', right: '8px', bottom: '46px', left: '8px' }, maxZoom: 1.25 }"
      [minZoom]="0.3"
      [width]="weaving.frame().width"
      [height]="weaving.frame().height"
      [(nodes)]="weaving.nodes"
      [(edges)]="weaving.edges"
      [nodeTypes]="nodeTypes"
      [edgeTypes]="edgeTypes"
      [defaultEdgeOptions]="{ type: 'thread' }"
      [isValidConnection]="fits"
      [connectionRadius]="48"
      [panOnDrag]="false"
      [zoomOnScroll]="false"
      [zoomOnPinch]="false"
      [zoomOnDoubleClick]="false"
      [preventScrolling]="false"
      [autoPanOnNodeDrag]="false"
      [autoPanOnConnect]="false"
      [autoPanOnNodeFocus]="false"
      attributionPosition="bottom-right"
    >
      <wl-panel position="bottom-left">
        <button type="button" class="quiet" (click)="weaving.thread()">Thread it again</button>
      </wl-panel>
    </wire-loom>
  `,
})
export class Loom {
  protected readonly weaving = inject(Weaving);
  protected readonly nodeTypes = { bobbin: BobbinView, draft: DraftView, cloth: ClothView };
  protected readonly edgeTypes = { thread: ThreadEdge };
  protected readonly cutKeys = ['Backspace', 'Delete'];

  constructor() {
    const { nativeElement } = inject<ElementRef<HTMLElement>>(ElementRef);
    afterNextRender(() => {
      if (nativeElement.clientWidth < 560) this.weaving.thread('tall');
    });
  }

  /** Yarn goes to the warp or the weft, once; the draft goes to its own place. */
  protected readonly fits = (link: Connection | Edge): boolean =>
    (link.source === 'draft') === (link.targetHandle === 'draft') &&
    !this.weaving.edges().some(
      (edge) => edge.source === link.source && edge.targetHandle === link.targetHandle && edge !== link,
    );
}
