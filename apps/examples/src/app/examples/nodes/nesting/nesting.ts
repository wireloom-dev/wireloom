import { Component, ViewEncapsulation, signal } from '@angular/core';
import { Wireloom, Panel, injectFlow, provideFlow, type Edge, type Node } from '@wireloom/core';
import { Background } from '@wireloom/core/background';
import { Controls } from '@wireloom/core/controls';
import { MiniMap } from '@wireloom/core/minimap';

const at = (id: string, x: number, y: number, more: Partial<Node> = {}): Node => ({
  id,
  position: { x, y },
  data: { label: `Node ${id}` },
  className: 'light',
  ...more,
});

const red = 'rgba(255, 0, 0, 0.7)';

/**
 * The Vue Flow example of nesting. A child is added once the flow is ready, with `expandParent`, so its
 * parent grows around it; when it is measured it is kept inside with `extent: 'parent'` instead.
 */
@Component({
  selector: 'app-nodes-nesting',
  imports: [Background, Controls, MiniMap, Panel, Wireloom],
  providers: [provideFlow()],
  template: `
    <div class="nodes">
      <wire-loom
        fitView
        connectionMode="loose"
        [(nodes)]="nodes"
        [(edges)]="edges"
        (init)="addChild()"
        (nodesInitialized)="keepInside()"
      >
        <wl-minimap />
        <wl-controls />
        <wl-background />
        <wl-panel position="top-right">
          <button type="button" (click)="adopt()">changeParent 4b1 → 4</button>
        </wl-panel>
      </wire-loom>
    </div>
  `,
  styleUrl: '../nodes.css',
  encapsulation: ViewEncapsulation.None,
})
export default class Nesting {
  private readonly flow = injectFlow();

  protected readonly nodes = signal<Node[]>(
    [
      at('1', 250, 5, { type: 'input' }),
      at('2', 100, 100, { style: { backgroundColor: red } }),
      at('2a', 10, 50, { parentId: '2' }),
      at('3', 320, 100),
      at('4', 320, 200, { style: { backgroundColor: red, width: 300, height: 300 } }),
      at('4a', 15, 65, { parentId: '4', extent: 'parent' }),
      at('4b', 15, 120, {
        parentId: '4',
        style: { backgroundColor: 'rgba(255, 0, 255, 0.7)', width: 270, height: 150 },
      }),
      at('4b1', 20, 40, { parentId: '4b' }),
      at('4b2', 100, 100, { parentId: '4b' }),
    ].reverse(),
  );
  protected readonly edges = signal<Edge[]>(
    [
      ['1', '2'],
      ['1', '3'],
      ['2a', '4a'],
      ['3', '4'],
      ['3', '4b'],
      ['4a', '4b1'],
      ['4a', '4b2'],
      ['4b1', '4b2'],
    ].map(([source = '', target = '']) => ({ id: `e${source}-${target}`, source, target, animated: target === '2' })),
  );

  protected addChild(): void {
    this.flow.addNodes(
      at('999', 20, 100, { type: 'input', parentId: '2', expandParent: true, data: { label: 'Added later' } }),
    );
  }

  protected keepInside(): void {
    if (this.flow.getNode('999')?.expandParent) {
      this.flow.updateNode('999', { expandParent: false, extent: 'parent' });
    }
  }

  protected adopt(): void {
    this.flow.changeParent('4b1', '4');
  }
}
