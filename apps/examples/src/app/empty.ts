import { Component } from '@angular/core';
import { Wireloom, WlFlow, WlPane, WlViewport } from '@wireloom/core';

/** Two flows without nodes: one made of the kit, one written with the headless directives. */
@Component({
  selector: 'app-empty',
  imports: [Wireloom, WlFlow, WlPane, WlViewport],
  template: `
    <wire-loom id="kit" />
    <div wlFlow id="headless">
      <div wlPane><div wlViewport></div></div>
    </div>
  `,
  styles: ':host > * { display: block; height: 300px; }',
})
export class Empty {}
