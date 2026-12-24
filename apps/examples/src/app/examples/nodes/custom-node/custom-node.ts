import { Component, ViewEncapsulation, computed, signal } from '@angular/core';
import { Wireloom, type DefaultEdgeOptions, type Edge, type Node, type StyleDeclarations } from '@wireloom/core';
import { Background } from '@wireloom/core/background';
import { Controls } from '@wireloom/core/controls';
import { MiniMap } from '@wireloom/core/minimap';
import { ColorSelectorNode, type ColorSelectorNodeType } from './color-selector-node';

type ExampleNode = Node<{ label: string }, 'input' | 'output'> | ColorSelectorNodeType;

const initialColor = '#1A192B';

/**
 * A node type of your own, as a component in `[nodeTypes]`. Pick a color in the node: it is written into
 * the data of the node, and the background and the minimap follow.
 */
@Component({
  selector: 'app-nodes-custom-node',
  imports: [Background, Controls, MiniMap, Wireloom],
  template: `
    <div class="nodes">
      <wire-loom
        fitView
        snapToGrid
        [(nodes)]="nodes"
        [(edges)]="edges"
        [nodeTypes]="nodeTypes"
        [snapGrid]="[16, 16]"
        [minZoom]="0.3"
        [maxZoom]="2"
        [defaultEdgeOptions]="edgeOptions"
        [connectionLineStyle]="connectionLineStyle"
      >
        <wl-minimap [nodeColor]="nodeColor()" [nodeStrokeColor]="nodeStrokeColor()" />
        <wl-controls />
        <wl-background [bgColor]="color()" />
      </wire-loom>
    </div>
  `,
  styleUrl: '../nodes.css',
  encapsulation: ViewEncapsulation.None,
})
export default class CustomNode {
  protected readonly nodeTypes = { selectorNode: ColorSelectorNode };
  protected readonly connectionLineStyle: StyleDeclarations = { stroke: '#fff' };
  protected readonly edgeOptions: DefaultEdgeOptions = { animated: true, style: { stroke: '#fff' } };

  protected readonly nodes = signal<ExampleNode[]>([
    {
      id: '1',
      type: 'input',
      data: { label: 'An input node' },
      position: { x: 0, y: 50 },
      sourcePosition: 'right',
    },
    {
      id: '2',
      type: 'selectorNode',
      data: { color: initialColor },
      style: { border: '1px solid #777', padding: '10px', background: '#fff', color: '#222' },
      position: { x: 250, y: 50 },
    },
    {
      id: '3',
      type: 'output',
      data: { label: 'Output A' },
      position: { x: 550, y: 25 },
      targetPosition: 'left',
    },
    {
      id: '4',
      type: 'output',
      data: { label: 'Output B' },
      position: { x: 550, y: 100 },
      targetPosition: 'left',
    },
  ]);
  protected readonly edges = signal<Edge[]>([
    { id: 'e1-2', source: '1', target: '2' },
    { id: 'e2a-3', source: '2', sourceHandle: 'a', target: '3' },
    { id: 'e2b-4', source: '2', sourceHandle: 'b', target: '4' },
  ]);

  protected readonly color = computed(() => {
    const selector = this.nodes().find((node) => node.type === 'selectorNode');
    return selector?.type === 'selectorNode' ? selector.data.color : initialColor;
  });

  protected readonly nodeColor = computed(() => {
    const color = this.color();
    return (node: Node): string => (node.type === 'selectorNode' ? color : '#fff');
  });

  protected readonly nodeStrokeColor = computed(() => {
    const colors: Record<string, string> = { input: '#0041d0', selectorNode: this.color(), output: '#ff0072' };
    return (node: Node): string => colors[node.type ?? ''] ?? '#eee';
  });
}
