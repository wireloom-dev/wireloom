import { Component, ViewEncapsulation, input } from '@angular/core';
import type { PortalTarget } from '../types';

/** Where the templates of one layer are rendered. Each layer has one outlet. */
@Component({
  selector: '[wlPortalOutlet]',
  template: '',
  encapsulation: ViewEncapsulation.None,
})
export class WlPortalOutlet {
  /** The layer. */
  readonly wlPortalOutlet = input.required<PortalTarget>();
}
