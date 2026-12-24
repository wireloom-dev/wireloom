import { Component, signal } from '@angular/core';
import { Panel, Wireloom, injectFlow, provideFlow, type Edge, type Node } from '@wireloom/core';
import { SideNode } from './side-node';

/** The centre node and the sides it is connected on: two edges to each corner and one to each side. */
const links: [string, string, string][] = [
  ['01', 'left', 'bottom'],
  ['01', 'top', 'right'],
  ['02', 'top', 'left'],
  ['02', 'right', 'bottom'],
  ['03', 'right', 'top'],
  ['03', 'bottom', 'left'],
  ['04', 'bottom', 'right'],
  ['04', 'left', 'top'],
  ['10', 'top', 'bottom'],
  ['20', 'right', 'left'],
  ['30', 'bottom', 'top'],
  ['40', 'left', 'right'],
];

const places: [string, number, number][] = [
  ['00', 300, 250],
  ['01', 100, 50],
  ['02', 500, 50],
  ['03', 500, 500],
  ['04', 100, 500],
  ['10', 300, 5],
  ['20', 600, 250],
  ['30', 300, 600],
  ['40', 5, 250],
];

/**
 * Connections without a direction (`connectionMode="loose"`). A click on the pane adds a node there, and an end
 * of an edge can be dragged to another handle: reconnecting is off by default and switched on here with
 * `edgesReconnectable`. The two-way bound arrays take the changes without a handler.
 */
@Component({
  selector: 'app-undirectional',
  imports: [Panel, Wireloom],
  // The flow is the application's to talk to, from outside the element.
  providers: [provideFlow()],
  template: `
    <wire-loom
      [(nodes)]="nodes"
      [(edges)]="edges"
      [nodeTypes]="nodeTypes"
      connectionMode="loose"
      edgesReconnectable
      fitView
      (paneClick)="add($event)"
    >
      <wl-panel position="top-left">{{ nodes().length }} nodes, {{ edges().length }} edges</wl-panel>
    </wire-loom>
  `,
})
export default class Undirectional {
  private readonly flow = injectFlow();
  private added = 0;

  protected readonly nodeTypes = { sides: SideNode };
  protected readonly nodes = signal<Node[]>(
    places.map(([id, x, y]) => ({ id, type: 'sides', position: { x, y }, data: {} })),
  );
  protected readonly edges = signal<Edge[]>(
    links.map(([target, sourceHandle, targetHandle]) => ({
      id: `00-${target}-${sourceHandle}`,
      source: '00',
      target,
      sourceHandle,
      targetHandle,
      type: 'smoothstep',
    })),
  );

  protected add({ clientX, clientY }: MouseEvent): void {
    const position = this.flow.screenToFlowPosition({ x: clientX, y: clientY });
    this.added++;
    this.flow.addNodes({ id: `added-${String(this.added)}`, type: 'sides', position, data: {} });
  }
}
