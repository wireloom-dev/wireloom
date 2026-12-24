import { Component, ViewEncapsulation, signal } from '@angular/core';
import { Wireloom, Panel, type Edge, type Node } from '@wireloom/core';
import { Controls } from '@wireloom/core/controls';
import { BottomRightResizer } from './bottom-right-resizer';
import { CustomResizer } from './custom-resizer';
import { DefaultResizer } from './default-resizer';
import { FixedExtentNode } from './fixed-extent-node';
import { HorizontalResizer } from './horizontal-resizer';
import { resizerNodes } from './resizer-graph';
import { VerticalResizer } from './vertical-resizer';

/** `<wl-node-resizer>` and `<wl-node-resize-control>` from `@wireloom/core/node-resizer`, in six node types. */
@Component({
  selector: 'app-nodes-node-resizer',
  imports: [Controls, Panel, Wireloom],
  template: `
    <div class="nodes resizer-page">
      <wire-loom
        fitView
        onlyRenderVisibleElements
        [(nodes)]="nodes"
        [(edges)]="edges"
        [nodeTypes]="nodeTypes"
        [minZoom]="0.2"
        [maxZoom]="5"
        [snapToGrid]="snap()"
      >
        <wl-controls />
        <wl-panel position="bottom-right">
          <button type="button" (click)="snap.set(!snap())">snapToGrid: {{ snap() ? 'on' : 'off' }}</button>
        </wl-panel>
      </wire-loom>
    </div>
  `,
  styles: `
    .resizer-page .padded {
      padding: 10px;
    }
    .resizer-page .extent {
      position: absolute;
      background: rgb(255 0 0 / 25%);
    }
  `,
  styleUrl: '../nodes.css',
  encapsulation: ViewEncapsulation.None,
})
export default class NodeResizerExample {
  protected readonly nodeTypes = {
    defaultResizer: DefaultResizer,
    customResizer: CustomResizer,
    verticalResizer: VerticalResizer,
    horizontalResizer: HorizontalResizer,
    bottomRightResizer: BottomRightResizer,
    fixedExtent: FixedExtentNode,
  };
  protected readonly nodes = signal<Node[]>(resizerNodes);
  protected readonly edges = signal<Edge[]>([]);
  protected readonly snap = signal(false);
}
