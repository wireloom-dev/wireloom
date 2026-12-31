import { Component } from '@angular/core';
import { injectEdgeRenderer } from '@wireloom/renderers/canvas';

/** Goes inside `<wire-loom>`. */
@Component({
  selector: 'app-renderer-switch',
  template: `<button type="button" (click)="change()">Edges: {{ renderer() }}</button>`,
})
export class RendererSwitch {
  protected readonly renderer = injectEdgeRenderer();

  protected change(): void {
    this.renderer.update((name) => (name === 'svg' ? 'canvas' : 'svg'));
  }
}
