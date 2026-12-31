import { Component, ViewEncapsulation, signal } from '@angular/core';
import { Panel, Wireloom, type Edge, type Node, type NodeTypes } from '@wireloom/core';
import { WlClipboard } from '@wireloom/plugins/clipboard';
import { WlContextMenu, WlMenu, WlMenuItem } from '@wireloom/plugins/context-menu';
import { WlDropZone, WlNodeSource } from '@wireloom/plugins/dnd';
import { WlEditableEdges } from '@wireloom/plugins/editable-edges';
import { WlHelperLines } from '@wireloom/plugins/helper-lines';
import { WlHistory } from '@wireloom/plugins/history';
import { WlLasso } from '@wireloom/plugins/lasso';
import { shapeNodeTypes } from '@wireloom/plugins/shapes';

/**
 * An editor in a component with a shadow root, which keeps it apart from the styles of the page. The component loads
 * the stylesheet of the kit itself, and the plugins need nothing else.
 */
@Component({
  selector: 'app-shadow-root-editor',
  imports: [
    Panel,
    WlClipboard,
    WlContextMenu,
    WlDropZone,
    WlEditableEdges,
    WlHelperLines,
    WlHistory,
    WlLasso,
    WlMenu,
    WlMenuItem,
    WlNodeSource,
    Wireloom,
  ],
  template: `
    <wire-loom
      wlClipboard
      wlDropZone
      wlEditableEdges
      wlHelperLines
      wlHistory
      wlLasso
      lassoMode="complement"
      [wlContextMenu]="{ node: menu }"
      [nodeTypes]="nodeTypes"
      [(nodes)]="nodes"
      [(edges)]="edges"
    >
      <wl-panel position="top-right">
        <button type="button" wlNodeSource="default">New step</button>
      </wl-panel>
    </wire-loom>
    <ng-template #menu>
      <div wlMenu aria-label="Step">
        <button wlMenuItem="selection.selectAll">Select all</button>
        <button wlMenuItem="history.undo">Undo</button>
      </div>
    </ng-template>
  `,
  styles: `
    @import '@wireloom/core/styles/style.css';

    :host {
      display: block;
      height: 100%;
    }
  `,
  encapsulation: ViewEncapsulation.ShadowDom,
})
export default class ShadowRootEditor {
  protected readonly nodeTypes: NodeTypes = shapeNodeTypes;
  protected readonly nodes = signal<Node[]>([
    { id: 'idea', type: 'rounded', position: { x: 80, y: 60 }, width: 160, height: 60, data: { label: 'Idea' } },
    { id: 'plan', position: { x: 420, y: 220 }, data: { label: 'Plan' } },
    { id: 'done', position: { x: 85, y: 420 }, data: { label: 'Done' } },
  ]);
  protected readonly edges = signal<Edge[]>([
    {
      id: 'idea-done',
      source: 'idea',
      target: 'done',
      type: 'editable-linear',
      pathOptions: {
        points: [
          { x: 60, y: 220 },
          { x: 260, y: 320 },
        ],
      },
    },
  ]);
}
