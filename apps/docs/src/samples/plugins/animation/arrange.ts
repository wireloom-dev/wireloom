import { Component, signal } from '@angular/core';
import { Panel, Wireloom, provideFlow, type Node } from '@wireloom/core';
import { easeCubicOut, injectNodeAnimation } from '@wireloom/plugins/animation';

@Component({
  selector: 'app-arrange',
  imports: [Panel, Wireloom],
  providers: [provideFlow()],
  template: `
    <wire-loom [(nodes)]="nodes" fitView>
      <wl-panel position="top-left">
        <button type="button" (click)="inRow()">In a row</button>
      </wl-panel>
    </wire-loom>
  `,
})
export class Arrange {
  private readonly animation = injectNodeAnimation();

  protected readonly nodes = signal<Node[]>([
    { id: 'a', position: { x: 0, y: 0 }, data: { label: 'A' } },
    { id: 'b', position: { x: 80, y: 120 }, data: { label: 'B' } },
  ]);

  protected async inRow(): Promise<void> {
    const targets = this.nodes().map(({ id }, index) => ({ id, position: { x: index * 200, y: 0 } }));
    const arrived = await this.animation.animateNodes(targets, { duration: 500, ease: easeCubicOut });
    if (!arrived) console.log('Somebody else had the nodes first.');
  }
}
