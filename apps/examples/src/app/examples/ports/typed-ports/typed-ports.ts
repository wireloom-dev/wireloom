import { Component, ViewEncapsulation, signal } from '@angular/core';
import { Panel, Wireloom, type Edge, type Node, type NodeTypes } from '@wireloom/core';
import { Background } from '@wireloom/core/background';
import { WlPorts, type PortTypes } from '@wireloom/plugins/ports';
import { RefusalNote } from './refusal-note';
import { ValueNode, type ValueData } from './value-node';

const node = (id: string, x: number, y: number, data: ValueData): Node => ({
  id,
  type: 'value',
  position: { x, y },
  data: { ...data },
});

/**
 * Ports with a type. An integer fits a number, but not the other way round, and a text takes everything. "Half" takes
 * one connection only. While you connect, the ports that do not fit are faded.
 */
@Component({
  selector: 'app-typed-ports',
  imports: [Background, Panel, RefusalNote, WlPorts, Wireloom],
  template: `
    <wire-loom
      [wlPorts]="types"
      edgesReconnectable
      fitView
      [fitViewOptions]="{ maxZoom: 1 }"
      [nodeTypes]="nodeTypes"
      [(nodes)]="nodes"
      [(edges)]="edges"
    >
      <wl-background />
      <wl-panel position="top-left"><app-refusal-note /></wl-panel>
    </wire-loom>
  `,
  styleUrl: './typed-ports.css',
  encapsulation: ViewEncapsulation.None,
})
export default class TypedPorts {
  protected readonly types: PortTypes = {
    integer: { label: 'Integer' },
    number: { label: 'Number', accepts: ['integer'] },
    text: { label: 'Text', accepts: '*' },
  };
  protected readonly nodeTypes: NodeTypes = { value: ValueNode };
  protected readonly nodes = signal<Node[]>([
    node('count', 0, 0, { label: 'Count', gives: 'integer' }),
    node('year', 0, 100, { label: 'Year', gives: 'integer' }),
    node('name', 0, 200, { label: 'Name', gives: 'text' }),
    node('half', 250, 50, { label: 'Half', takes: 'number', max: 1, gives: 'number' }),
    node('index', 500, 0, { label: 'Index', takes: 'integer' }),
    node('print', 500, 150, { label: 'Print', takes: 'text' }),
  ]);
  protected readonly edges = signal<Edge[]>([]);
}
