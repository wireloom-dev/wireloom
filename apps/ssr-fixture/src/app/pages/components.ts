import { Component, signal } from '@angular/core';
import { Handle, Panel, Wireloom, injectNodeContext, type Edge, type Node } from '@wireloom/core';
import { Background } from '@wireloom/core/background';
import { ControlButton, Controls } from '@wireloom/core/controls';
import { MiniMap, MiniMapNodeTemplate } from '@wireloom/core/minimap';
import { NodeResizer } from '@wireloom/core/node-resizer';
import { box, frame, handle } from '../graph';

/** A node with the controls that change its size, always there. */
@Component({
  selector: 'app-resizable',
  imports: [Handle, NodeResizer],
  template: `
    <wl-node-resizer minWidth="80" minHeight="30" />
    <wl-handle type="target" position="left" />
    Resizable {{ node.id() }}
    <wl-handle type="source" position="right" />
  `,
  host: { class: 'card' },
})
class ResizableNode {
  protected readonly node = injectNodeContext();
}

/** What is added to a flow: backgrounds, controls, minimaps, panels and resizers. */
@Component({
  selector: 'app-components',
  imports: [Background, ControlButton, Controls, MiniMap, MiniMapNodeTemplate, Panel, Wireloom],
  template: `
    <div class="frame">
      <wire-loom
        [(nodes)]="nodes"
        [(edges)]="edges"
        [nodeTypes]="{ resizable: ResizableNode }"
        [width]="frame.width"
        [height]="frame.height"
        forceColorMode="dark"
        fitView
        (paneClick)="heard.set(heard() + ' pane')"
      >
        <wl-background id="small" variant="lines" [gap]="20" />
        <wl-background id="large" variant="cross" [gap]="100" />
        <wl-background />
        <wl-controls>
          <wl-control-button command="selection.delete" ariaLabel="Delete">x</wl-control-button>
        </wl-controls>
        <wl-controls position="top-left" orientation="horizontal" [showInteractive]="false" />
        <wl-minimap pannable zoomable (minimapClick)="heard.set(heard() + ' first')" />
        <wl-minimap position="top-right" width="100" height="75" (minimapClick)="heard.set(heard() + ' second')">
          <ng-template wlMiniMapNode let-x="x" let-y="y"><svg:circle r="30" [attr.cx]="x" [attr.cy]="y" /></ng-template>
        </wl-minimap>
        <wl-panel position="top-center">Panel</wl-panel>
      </wire-loom>
    </div>
    <output>heard:{{ heard() }}</output>
  `,
})
export class Components {
  protected readonly frame = frame;
  protected readonly ResizableNode = ResizableNode;
  protected readonly heard = signal('');
  protected readonly nodes = signal<Node[]>([
    {
      id: 'r',
      type: 'resizable',
      position: { x: 0, y: 0 },
      data: {},
      width: 160,
      height: 60,
      handles: [handle('target', 'left', 160, 60, 0), handle('source', 'right', 160, 60, 0)],
    },
    box('b', 260, 120),
  ]);
  protected readonly edges = signal<Edge[]>([{ id: 'r-b', source: 'r', target: 'b' }]);
}
