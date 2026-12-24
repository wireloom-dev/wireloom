import { Component } from '@angular/core';
import { injectFlow } from '@wireloom/core';
import { easeCubicOut, injectNodeAnimation } from '@wireloom/plugins/animation';

// Inside a flow.
@Component({
  selector: 'app-centre-button',
  template: `<button type="button" (click)="centre()">Centre</button>`,
})
export class CentreButton {
  private readonly flow = injectFlow();
  private readonly animation = injectNodeAnimation();

  protected async centre(): Promise<void> {
    const duration = this.animation.reducedMotion() ? 0 : 300;
    await this.flow.setCenter(200, 100, { duration, ease: easeCubicOut });
  }
}
