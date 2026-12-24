import { Component, signal } from '@angular/core';
import { Position, Wireloom, type Align, type Edge, type Node } from '@wireloom/core';
import { GenericPage } from '../../generic-page';
import { ToolbarNode, type ToolbarNodeType } from './toolbar-node';

const positions: readonly Position[] = [Position.Top, Position.Right, Position.Bottom, Position.Left];
const alignments: readonly Align[] = ['start', 'center', 'end'];

const defaultNode: ToolbarNodeType = {
  id: 'default-node',
  type: 'ToolbarNode',
  data: { label: 'toolbar top', toolbarPosition: Position.Top },
  position: { x: 0, y: -200 },
  class: 'angular-flow__node-default',
};

const nodes = positions.flatMap((position, column) =>
  alignments.map((align, row): ToolbarNodeType => ({
    id: `node-${align}-${position}`,
    type: 'ToolbarNode',
    data: {
      label: `toolbar ${position} ${align}`,
      toolbarPosition: position,
      toolbarAlign: align,
      toolbarVisible: true,
    },
    class: 'angular-flow__node-default',
    position: { x: column * 300, y: row * 100 },
  })),
);

@Component({
  selector: 'app-node-toolbar-general',
  imports: [Wireloom],
  template: `
    <wire-loom
      id="1"
      [(nodes)]="nodes"
      [(edges)]="edges"
      [nodeTypes]="nodeTypes"
      edgesReconnectable
      (reconnect)="reconnect($event)"
      fitView
    />
  `,
})
export default class NodeToolbarGeneral extends GenericPage {
  protected readonly nodeTypes = { ToolbarNode };
  readonly nodes = signal<Node[]>([defaultNode, ...nodes]);
  readonly edges = signal<Edge[]>([{ id: 'first-edge', source: 'default-node', target: 'node-start-top' }]);
}
