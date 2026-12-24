import { Component, computed, effect, signal } from '@angular/core';
import { injectFlow, injectNodeConnections, injectNodesData, type Node } from '@wireloom/core';

/** Prints the data of other nodes, and how often that data changed: a move or a selection must not count. */
@Component({
  selector: 'app-data-updates-node',
  template: `
    <output data-testid="data-renders">{{ updates() }}</output>
    <output data-testid="node-data">{{ value(node()) ?? 'missing' }}</output>
    <output data-testid="source-node-data">{{ source() }}</output>
    <output data-testid="nodes-data">{{ all() }}</output>
    <button type="button" (click)="move()">Move observed node</button>
    <button type="button" (click)="select()">Select observed node</button>
    <button type="button" (click)="flow.updateNodeData('a', { value: 'updated' })">Update observed data</button>
  `,
  host: { class: 'nodrag nopan' },
})
export class DataUpdatesNode {
  protected readonly flow = injectFlow();
  protected readonly node = injectNodesData('a');
  private readonly nodes = injectNodesData(['a', 'b']);
  // This node has no incoming connection, so there is no source to look up.
  private readonly connections = injectNodeConnections({ handleType: 'target' });
  private readonly sourceNode = injectNodesData(computed(() => this.connections()[0]?.source ?? ''));

  protected readonly updates = signal(0);
  protected readonly source = computed(() => JSON.stringify(this.sourceNode() ?? null));
  protected readonly all = computed(() =>
    this.nodes()
      .map((node) => `${node.id}:${this.value(node) ?? ''}`)
      .join(','),
  );

  constructor() {
    effect(() => {
      this.node();
      this.nodes();
      this.sourceNode();
      this.updates.update((updates) => updates + 1);
    });
  }

  protected value(node: Pick<Node, 'data'> | null | undefined): string | undefined {
    return node?.data['value'] as string | undefined;
  }

  protected move(): void {
    this.updateObserved(({ position }) => ({ position: { x: position.x + 10, y: position.y } }));
  }

  protected select(): void {
    this.updateObserved(({ selected }) => ({ selected: !selected }));
  }

  private updateObserved(update: (node: Node) => Partial<Node>): void {
    this.flow.setNodes((nodes) => nodes.map((node) => (node.id === 'a' ? { ...node, ...update(node) } : node)));
  }
}
