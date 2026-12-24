import { Component, ViewEncapsulation, computed, input, linkedSignal } from '@angular/core';
import {
  Panel,
  Wireloom,
  injectFlowRuntime,
  Position,
  provideFlow,
  type Edge,
  type Node,
  type NodeHandle,
} from '@wireloom/core';

const REGIONS = 3;
const GROUPS = 4;
const LEAVES = 36;

/** Where the handles are. Without them each node has to be rendered once to be measured. */
const HANDLES: NodeHandle[] = [
  { type: 'target', position: Position.Top, x: 47, y: -3, width: 6, height: 6 },
  { type: 'source', position: Position.Bottom, x: 47, y: 37, width: 6, height: 6 },
];

/**
 * Regions with groups with nodes in them, so that sizes go from 100 to 3,000. Or only the first group, which is
 * all in view: the page starts with it, because a server that knows no sizes sends every node.
 */
function graph(isWhole: boolean): { nodes: Node[]; edges: Edge[] } {
  const nodes: Node[] = [];
  const edges: Edge[] = [];
  const add = (id: string, x: number, y: number, width: number, height: number, parentId?: string): void => {
    const isLeaf = parentId !== undefined && width === 100;
    nodes.push({
      id,
      position: { x, y },
      width,
      height,
      data: { label: isLeaf ? id : '' },
      ...(isLeaf ? {} : { type: 'group' }),
      ...(isWhole && { handles: isLeaf ? HANDLES : [] }),
      ...(parentId !== undefined && { parentId }),
    });
  };
  for (let region = 0; region < (isWhole ? REGIONS : 1); region++) {
    const regionId = `r${String(region + 1)}`;
    add(regionId, region * 3200, 0, 3000, 660);
    for (let group = 0; group < (isWhole ? GROUPS : 1); group++) {
      const groupId = `${regionId}.${String(group + 1)}`;
      add(groupId, 20 + group * 745, 20, 725, 620, regionId);
      for (let leaf = 0; leaf < LEAVES; leaf++) {
        const id = `${groupId}.${String(leaf + 1)}`;
        add(id, 15 + (leaf % 6) * 118, 15 + Math.floor(leaf / 6) * 100, 100, 40, groupId);
        if (leaf >= 6) edges.push({ id: `to-${id}`, source: `${groupId}.${String(leaf - 5)}`, target: id });
      }
    }
  }
  return { nodes, edges };
}

/** A flow that knows nothing of its index. */
@Component({
  selector: 'app-regions-flow',
  imports: [Panel, Wireloom],
  providers: [provideFlow()],
  template: `
    <wire-loom [(nodes)]="nodes" [(edges)]="edges" [minZoom]="0.05" panOnScroll onlyRenderVisibleElements>
      <wl-panel position="bottom-left">
        <output>{{ inView() }} of {{ nodes().length }} nodes in view</output>
      </wl-panel>
    </wire-loom>
  `,
  encapsulation: ViewEncapsulation.None,
})
export class RegionsFlow {
  private readonly spatial = injectFlowRuntime().spatial;
  readonly isWhole = input(false);
  private readonly graph = computed(() => graph(this.isWhole()));
  protected readonly nodes = linkedSignal<Node[]>(() => this.graph().nodes);
  protected readonly edges = linkedSignal<Edge[]>(() => this.graph().edges);
  protected readonly inView = computed(() => this.spatial.visibleNodeIds().length);
}
