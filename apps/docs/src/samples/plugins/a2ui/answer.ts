import { A2uiRendererService, SurfaceComponent } from '@a2ui/angular';
import { Component, inject } from '@angular/core';

@Component({
  selector: 'app-answer',
  imports: [SurfaceComponent],
  template: `<a2ui-surface surfaceId="plan" />`,
})
export class Answer {
  private readonly renderer = inject(A2uiRendererService);

  /** Call it with each message of the agent, however it arrives. */
  receive(message: object): void {
    this.renderer.processMessages([message]);
  }
}
