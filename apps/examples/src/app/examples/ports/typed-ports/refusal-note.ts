import { Component, ViewEncapsulation } from '@angular/core';
import { injectPorts } from '@wireloom/plugins/ports';

/** Says why the last connection was refused. A screen reader hears it from the flow, so this is no live region. */
@Component({
  selector: 'app-refusal-note',
  template: `{{ ports.refusal()?.message ?? 'Connect two ports.' }}`,
  encapsulation: ViewEncapsulation.None,
})
export class RefusalNote {
  protected readonly ports = injectPorts();
}
