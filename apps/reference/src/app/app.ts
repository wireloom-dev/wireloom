import { Component, computed } from '@angular/core';
import { Wireloom, type FlowDefaults } from '@wireloom/core';
import { Controls } from '@wireloom/core/controls';
import { MiniMap } from '@wireloom/core/minimap';
import { connectionCheck } from '../shared/settings';
import { EventLog } from './event-log';
import { PortsNode } from './ports-node';
import { ResizableNode } from './resizable-node';
import { current, edges, nodes, page } from './session';

/**
 * The page of `react/main.tsx`, written with the library: two arrays, bound both ways. An option a scenario does not
 * name is `undefined`, which is the default of the library.
 */
@Component({
  selector: 'app-root',
  imports: [Controls, EventLog, MiniMap, Wireloom],
  template: `
    <div class="page">
      <wire-loom
        [(nodes)]="nodes"
        [(edges)]="edges"
        [nodeTypes]="nodeTypes"
        [defaultViewport]="flow().defaultViewport"
        [minZoom]="flow().minZoom"
        [maxZoom]="flow().maxZoom"
        [translateExtent]="flow().translateExtent"
        [panOnDrag]="flow().panOnDrag"
        [panOnScroll]="flow().panOnScroll"
        [panOnScrollSpeed]="flow().panOnScrollSpeed"
        [panOnScrollMode]="flow().panOnScrollMode"
        [zoomOnScroll]="flow().zoomOnScroll"
        [zoomOnPinch]="flow().zoomOnPinch"
        [zoomOnDoubleClick]="flow().zoomOnDoubleClick"
        [preventScrolling]="flow().preventScrolling"
        [paneDragThreshold]="flow().paneDragThreshold"
        [nodeOrigin]="flow().nodeOrigin"
        [nodeExtent]="flow().nodeExtent"
        [nodesDraggable]="flow().nodesDraggable"
        [nodeDragThreshold]="flow().nodeDragThreshold"
        [snapToGrid]="flow().snapToGrid"
        [snapGrid]="flow().snapGrid"
        [autoPanOnNodeDrag]="flow().autoPanOnNodeDrag"
        [autoPanOnConnect]="flow().autoPanOnConnect"
        [autoPanOnSelection]="flow().autoPanOnSelection"
        [autoPanOnNodeFocus]="flow().autoPanOnNodeFocus"
        [autoPanSpeed]="flow().autoPanSpeed"
        [selectNodesOnDrag]="flow().selectNodesOnDrag"
        [elevateNodesOnSelect]="flow().elevateNodesOnSelect"
        [edgesReconnectable]="flow().edgesReconnectable"
        [reconnectRadius]="flow().reconnectRadius"
        [nodesConnectable]="flow().nodesConnectable"
        [connectionMode]="flow().connectionMode"
        [connectionRadius]="flow().connectionRadius"
        [connectionDragThreshold]="flow().connectionDragThreshold"
        [connectOnClick]="flow().connectOnClick"
        [isValidConnection]="check()"
        [elementsSelectable]="flow().elementsSelectable"
        [selectionOnDrag]="flow().selectionOnDrag"
        [selectionMode]="flow().selectionMode"
        [deleteKeyCode]="flow().deleteKeyCode"
        [selectionKeyCode]="flow().selectionKeyCode"
        [multiSelectionKeyCode]="flow().multiSelectionKeyCode"
        [panActivationKeyCode]="flow().panActivationKeyCode"
        [zoomActivationKeyCode]="flow().zoomActivationKeyCode"
        [nodesFocusable]="flow().nodesFocusable"
        [edgesFocusable]="flow().edgesFocusable"
        [disableKeyboardA11y]="flow().disableKeyboardA11y"
        [fitView]="flow().fitView"
        [fitViewOptions]="flow().fitViewOptions"
      >
        <ng-container appEventLog />
        @if (page.controls) {
          <wl-controls [fitViewOptions]="flow().fitViewOptions" />
        }
        @if (page.minimap) {
          <wl-minimap
            [pannable]="minimap().pannable ?? false"
            [zoomable]="minimap().zoomable ?? false"
            [inversePan]="minimap().inversePan ?? false"
            [zoomStep]="minimap().zoomStep ?? 1"
          />
        }
      </wire-loom>
    </div>
  `,
})
export class App {
  protected readonly page = page;
  protected readonly nodeTypes = { ports: PortsNode, resizable: ResizableNode };
  protected readonly nodes = nodes;
  protected readonly edges = edges;
  protected readonly flow = computed<FlowDefaults>(() => current().flow ?? {});
  protected readonly minimap = computed(() => current().minimap ?? {});
  protected readonly check = computed(() => connectionCheck(current().rule));
}
