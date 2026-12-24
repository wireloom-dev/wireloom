import { Component, signal } from '@angular/core';
import { PanOnScrollMode, Panel, Wireloom, type Edge, type Node } from '@wireloom/core';
import { Controls } from '@wireloom/core/controls';
import { MiniMap } from '@wireloom/core/minimap';

/**
 * The switches of what a user can do, each a signal bound to an input of the flow. The last event is written
 * below them; the "capture" switches say whether pane and element events are written too.
 */
@Component({
  selector: 'app-interaction',
  imports: [Controls, MiniMap, Panel, Wireloom],
  template: `
    <wire-loom
      [(nodes)]="nodes"
      [(edges)]="edges"
      [nodesDraggable]="options.nodesDraggable()"
      [nodesConnectable]="options.nodesConnectable()"
      [elementsSelectable]="options.elementsSelectable()"
      [zoomOnScroll]="options.zoomOnScroll()"
      [zoomOnPinch]="options.zoomOnPinch()"
      [zoomOnDoubleClick]="options.zoomOnDoubleClick()"
      [panOnScroll]="options.panOnScroll()"
      [panOnScrollMode]="panOnScrollMode()"
      [panOnDrag]="options.panOnDrag()"
      [nodeDragThreshold]="0"
      (nodeDragStart)="say('drag start of node ' + $event.node.id)"
      (nodeDragStop)="say('drag stop of node ' + $event.node.id)"
      (nodeClick)="captureElement() && say('click on node ' + $event.node.id)"
      (edgeClick)="captureElement() && say('click on edge ' + $event.edge.id)"
      (paneClick)="capturePaneClick() && say('click on the pane')"
      (paneContextMenu)="capturePaneClick() && say('context menu of the pane')"
      (paneScroll)="capturePaneScroll() && say('scroll on the pane')"
      (moveEnd)="say('viewport at ' + $event.viewport.x.toFixed() + ', ' + $event.viewport.y.toFixed())"
    >
      <wl-minimap />
      <wl-controls />
      <wl-panel position="top-right">
        @for (option of switches; track option.name) {
          <label>
            <input type="checkbox" [checked]="option.value()" (change)="option.value.set(box.checked)" #box />
            {{ option.name }}
          </label>
        }
        <label>
          panOnScrollMode
          <select (change)="setMode(mode.value)" #mode>
            <option value="free">free</option>
            <option value="horizontal">horizontal</option>
            <option value="vertical">vertical</option>
          </select>
        </label>
        <output>{{ last() }}</output>
      </wl-panel>
    </wire-loom>
  `,
  styles: `
    label,
    output {
      display: block;
      font-size: 12px;
    }
  `,
})
export default class Interaction {
  protected readonly options = {
    nodesDraggable: signal(false),
    nodesConnectable: signal(false),
    elementsSelectable: signal(false),
    zoomOnScroll: signal(false),
    zoomOnPinch: signal(false),
    zoomOnDoubleClick: signal(false),
    panOnScroll: signal(false),
    panOnDrag: signal(true),
  };
  protected readonly capturePaneClick = signal(false);
  protected readonly capturePaneScroll = signal(false);
  protected readonly captureElement = signal(false);
  protected readonly switches = [
    ...Object.entries(this.options).map(([name, value]) => ({ name, value })),
    { name: 'capture pane clicks', value: this.capturePaneClick },
    { name: 'capture pane scroll', value: this.capturePaneScroll },
    { name: 'capture element clicks', value: this.captureElement },
  ];
  protected readonly panOnScrollMode = signal<PanOnScrollMode>(PanOnScrollMode.Free);
  protected readonly last = signal('Nothing yet');

  protected readonly nodes = signal<Node[]>([
    { id: '1', type: 'input', data: { label: 'Node 1' }, position: { x: 250, y: 5 } },
    { id: '2', data: { label: 'Node 2' }, position: { x: 100, y: 100 } },
    { id: '3', data: { label: 'Node 3' }, position: { x: 400, y: 100 } },
    { id: '4', data: { label: 'Node 4' }, position: { x: 400, y: 200 } },
  ]);
  protected readonly edges = signal<Edge[]>([
    { id: 'e1-2', source: '1', target: '2', animated: true },
    { id: 'e1-3', source: '1', target: '3' },
  ]);

  protected setMode(mode: string): void {
    this.panOnScrollMode.set(Object.values(PanOnScrollMode).find((value) => value === mode) ?? PanOnScrollMode.Free);
  }

  protected say(what: string): void {
    this.last.set(what);
  }
}
