import { Component, ViewEncapsulation, signal } from '@angular/core';
import { Panel, Wireloom, provideFlow, type Edge, type Node } from '@wireloom/core';
import { injectAutoLayout } from '@wireloom/layout';
import { dagreEngine } from '@wireloom/layout/dagre';

const inGroup = (id: string, parentId: string): Node => ({
  id,
  parentId,
  extent: 'parent',
  position: { x: 0, y: 0 },
  data: { label: `node ${id}` },
});
const group = (id: string): Node => ({ id, type: 'group', position: { x: 0, y: 0 }, data: {} });

/** Groups that are laid out by themselves: a new node finds its place, and its group grows around it. */
@Component({
  selector: 'app-auto-layout-groups',
  imports: [Panel, Wireloom],
  providers: [provideFlow()],
  template: `
    <div class="layout-page">
      <wire-loom [(nodes)]="nodes" [(edges)]="edges" fitView>
        <wl-panel position="top-left" class="buttons">
          <button type="button" (click)="add('one')">add to the first group</button>
          <button type="button" (click)="add('two')">add to the second group</button>
        </wl-panel>
      </wire-loom>
    </div>
  `,
  styleUrl: '../layout.css',
  encapsulation: ViewEncapsulation.None,
})
export default class AutoLayoutGroups {
  protected readonly nodes = signal<Node[]>([
    group('one'),
    inGroup('a', 'one'),
    inGroup('b', 'one'),
    group('two'),
    inGroup('c', 'two'),
    inGroup('d', 'two'),
    { id: 'end', type: 'output', position: { x: 0, y: 0 }, data: { label: 'end' } },
  ]);
  protected readonly edges = signal<Edge[]>([
    { id: 'ab', source: 'a', target: 'b' },
    { id: 'cd', source: 'c', target: 'd' },
    { id: 'bc', source: 'b', target: 'c' },
    { id: 'd-end', source: 'd', target: 'end' },
  ]);
  protected readonly layout = injectAutoLayout({
    engine: dagreEngine(),
    padding: { top: 30, right: 20, bottom: 20, left: 20 },
    auto: true,
  });

  protected add(parentId: 'one' | 'two'): void {
    const id = `n${this.nodes().length.toString()}`;
    const source = parentId === 'one' ? 'a' : 'c';
    this.nodes.update((nodes) => [...nodes, inGroup(id, parentId)]);
    this.edges.update((edges) => [...edges, { id: `${source}-${id}`, source, target: id }]);
  }
}
