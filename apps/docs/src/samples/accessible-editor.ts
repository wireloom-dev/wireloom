import { DOCUMENT } from '@angular/common';
import { Component, ViewEncapsulation, inject, input, signal } from '@angular/core';
import {
  Handle,
  Panel,
  Wireloom,
  injectFlow,
  provideWireloom,
  withCommands,
  withKeymap,
  type AriaLabelConfig,
  type Edge,
  type FlowCommand,
  type Node,
} from '@wireloom/core';
import { ControlButton } from '@wireloom/core/controls';
import { NodeToolbar } from '@wireloom/core/node-toolbar';

type StepNode = Node<{ label: string }, 'step'>;

/** Connects the two selected nodes, for who cannot drag from handle to handle. */
const connectSelected: FlowCommand<undefined, boolean> = {
  id: 'app.connect',
  title: 'Connect the selected nodes',
  canExecute: () => injectFlow().getSelectedNodes().length === 2,
  execute: () => {
    const flow = injectFlow();
    const [source, target] = flow.getSelectedNodes();
    if (!source || !target) return false;
    flow.addEdges([{ id: `${source.id}-${target.id}`, source: source.id, target: target.id }]);
    return true;
  },
};

/** The toolbar comes after all nodes in the tab order; this key goes there from the selected node. */
const focusToolbar: FlowCommand<undefined, undefined> = {
  id: 'app.focusToolbar',
  title: 'Go to the toolbar of the node',
  execute: () => {
    inject(DOCUMENT).querySelector<HTMLElement>('.angular-flow__node-toolbar button')?.focus();
    return undefined;
  },
};

@Component({
  selector: 'app-step-node',
  imports: [Handle, NodeToolbar],
  template: `
    <wl-node-toolbar>
      <button type="button" (keydown.escape)="back()" (click)="rename()">Rename {{ data().label }}</button>
    </wl-node-toolbar>
    <wl-handle type="target" position="left" />
    {{ data().label }}
    <wl-handle type="source" position="right" />
  `,
  // The parts are in the elements of the flow, so the styles are not scoped to this component.
  encapsulation: ViewEncapsulation.None,
  styles: `
    /* The handle looks the same and takes a press on 24 by 24 pixels. */
    .angular-flow__handle::after {
      content: '';
      position: absolute;
      inset: 50% auto auto 50%;
      width: 24px;
      height: 24px;
      transform: translate(-50%, -50%);
    }
  `,
})
export class StepNodeView {
  readonly id = input.required<string>();
  readonly data = input.required<StepNode['data']>();
  private readonly flow = injectFlow<StepNode>();
  private readonly document = inject(DOCUMENT);

  protected rename(): void {
    this.flow.updateNodeData(this.id(), { label: `${this.data().label}!` });
  }

  protected back(): void {
    this.document.querySelector<HTMLElement>(`.angular-flow__node[data-id="${this.id()}"]`)?.focus();
  }
}

@Component({
  selector: 'app-accessible-editor',
  imports: [ControlButton, Panel, Wireloom],
  providers: [
    provideWireloom(withCommands(connectSelected, focusToolbar), withKeymap({ 'Alt+F10': 'app.focusToolbar' })),
  ],
  template: `
    <wire-loom
      aria-label="Order process"
      multiSelectionKeyCode="Shift"
      [selectionKeyCode]="null"
      [(nodes)]="nodes"
      [(edges)]="edges"
      [nodeTypes]="nodeTypes"
      [ariaLabelConfig]="texts"
    >
      <wl-panel position="top-left" role="toolbar" aria-label="Edit">
        <!-- For who cannot drag a node, the canvas, or a connection. -->
        <wl-control-button command="selection.move" [commandInput]="{ x: 20, y: 0 }" ariaLabel="Move right"
          >→</wl-control-button
        >
        <wl-control-button command="viewport.panBy" [commandInput]="{ x: -50, y: 0 }" ariaLabel="Show what is right"
          >⇥</wl-control-button
        >
        <wl-control-button command="app.connect">⤳</wl-control-button>
      </wl-panel>
    </wire-loom>
  `,
  host: { style: 'display: block; height: 100vh' },
})
export class AccessibleEditor {
  protected readonly nodeTypes = { step: StepNodeView };
  protected readonly nodes = signal<StepNode[]>([
    { id: '1', type: 'step', data: { label: 'Order' }, position: { x: 100, y: 120 } },
    { id: '2', type: 'step', data: { label: 'Payment' }, position: { x: 300, y: 120 } },
    { id: '3', type: 'step', data: { label: 'Delivery' }, position: { x: 500, y: 220 } },
  ]);
  protected readonly edges = signal<Edge[]>([{ id: '1-2', source: '1', target: '2' }]);

  /** An edge is named by what its nodes are called, and not by their ids. */
  protected readonly texts: Partial<AriaLabelConfig> = {
    'edge.ariaLabel': ({ source, target }) => `From ${this.titleOf(source)} to ${this.titleOf(target)}`,
  };

  private titleOf(id: string): string {
    return this.nodes().find((node) => node.id === id)?.data.label ?? id;
  }
}
