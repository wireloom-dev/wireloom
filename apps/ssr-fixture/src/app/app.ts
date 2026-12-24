import { Component, signal } from '@angular/core';
import { Wireloom, WlFlow, WlPane, WlViewport } from '@wireloom/core';

@Component({
  selector: 'app-root',
  imports: [Wireloom, WlFlow, WlPane, WlViewport],
  template: `
    <h1>Wireloom SSR fixture</h1>
    <button type="button" (click)="count.set(count() + 1)">Clicked {{ count() }}</button>
    <wire-loom id="kit" />
    <div wlFlow id="headless">
      <div wlPane><div wlViewport></div></div>
    </div>
  `,
  styles: '[wlFlow], wire-loom { display: block; height: 300px; }',
})
export class App {
  protected readonly count = signal(0);
}
