import { Component, signal } from '@angular/core';
import { Wireloom, type Edge, type Node } from '@wireloom/core';
import { WlPorts, type PortMessage, type PortResolver } from '@wireloom/plugins/ports';

@Component({
  selector: 'app-ports-from-data',
  imports: [WlPorts, Wireloom],
  template: `
    <wire-loom
      [wlPorts]="{ order: {}, invoice: {} }"
      [portOf]="portOf"
      [portMessage]="message"
      [(nodes)]="nodes"
      [(edges)]="edges"
    />
  `,
})
export class PortsFromData {
  protected readonly nodes = signal<Node[]>([
    { id: 'a', position: { x: 0, y: 0 }, data: { label: 'Order', gives: 'order' } },
    { id: 'b', position: { x: 200, y: 100 }, data: { label: 'Archive', takes: 'invoice' } },
  ]);
  protected readonly edges = signal<Edge[]>([]);

  /** `undefined` for a handle without rules. */
  protected readonly portOf: PortResolver = ({ type }, { data }) => {
    const name = data[type === 'source' ? 'gives' : 'takes'];
    return typeof name === 'string' ? { type: name } : undefined;
  };

  protected readonly message: PortMessage = ({ reason, source, target }) =>
    reason === 'type' ? `${source?.type ?? ''} passt nicht zu ${target?.type ?? ''}.` : 'Hier ist schon alles belegt.';
}
