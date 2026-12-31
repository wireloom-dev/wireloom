import { Component, effect } from '@angular/core';
import { Wireloom, provideWireloom, type Edge, type Node } from '@wireloom/core';
import { injectAgentSettings, withAgentSettings } from '@wireloom/core/agent-settings';
import { withAgentTools } from '@wireloom/primitives/agent-tools';

/** Inside the flow: saves what an agent has set. `canvas.change(saved)` restores it. */
@Component({ selector: 'app-save-canvas', template: '' })
export class SaveCanvas {
  private readonly canvas = injectAgentSettings();

  constructor() {
    effect(() => {
      console.log('save this', JSON.stringify(this.canvas.settings()));
    });
  }
}

@Component({
  selector: 'app-canvas-editor',
  imports: [SaveCanvas, Wireloom],
  providers: [provideWireloom(withAgentTools(), withAgentSettings())],
  template: `
    <wire-loom [nodes]="nodes" [edges]="edges" fitView>
      <app-save-canvas />
    </wire-loom>
  `,
})
export class CanvasEditor {
  protected readonly nodes: Node[] = [
    { id: 'a', position: { x: 0, y: 0 }, data: { label: 'Order' } },
    { id: 'b', position: { x: 0, y: 120 }, data: { label: 'Pay' } },
  ];
  protected readonly edges: Edge[] = [{ id: 'ab', source: 'a', target: 'b' }];
}
