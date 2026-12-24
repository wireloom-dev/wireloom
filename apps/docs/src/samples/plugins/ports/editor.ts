import { Component, input, signal } from '@angular/core';
import { Handle, Panel, Wireloom, type Edge, type Node, type NodeTypes } from '@wireloom/core';
import { WlPort, WlPorts, injectPorts, type PortTypes } from '@wireloom/plugins/ports';

@Component({
  selector: 'app-divide-node',
  imports: [Handle, WlPort],
  template: `
    <wl-handle type="target" position="left" wlPort="number" [portMax]="1" />
    {{ data().label }}
    <wl-handle type="source" position="right" wlPort="number" />
  `,
})
export class DivideNode {
  readonly data = input.required<{ label: string }>();
}

@Component({ selector: 'app-why-not', template: `{{ ports.refusal()?.message }}` })
export class WhyNot {
  protected readonly ports = injectPorts();
}

@Component({
  selector: 'app-typed-editor',
  imports: [Panel, WhyNot, WlPorts, Wireloom],
  template: `
    <wire-loom [wlPorts]="types" [nodeTypes]="nodeTypes" [(nodes)]="nodes" [(edges)]="edges">
      <wl-panel position="top-left"><app-why-not /></wl-panel>
    </wire-loom>
  `,
})
export class TypedEditor {
  protected readonly types: PortTypes = {
    integer: {},
    // Takes numbers and integers. An integer does not take a number.
    number: { accepts: ['integer'], label: 'Number' },
    text: { accepts: '*' },
  };
  protected readonly nodeTypes: NodeTypes = { divide: DivideNode };
  protected readonly nodes = signal<Node[]>([
    { id: 'a', type: 'divide', position: { x: 0, y: 0 }, data: { label: 'Half' } },
    { id: 'b', type: 'divide', position: { x: 200, y: 0 }, data: { label: 'Quarter' } },
  ]);
  protected readonly edges = signal<Edge[]>([]);
}
