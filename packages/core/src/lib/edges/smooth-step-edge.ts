import { Component, ViewEncapsulation } from '@angular/core';
import { BuiltInEdge } from './built-in-edge';

/** An edge of straight lines with round corners: the type `smoothstep`. */
@Component({
  selector: 'g[wlSmoothStepEdge]',
  template: '',
  encapsulation: ViewEncapsulation.None,
})
export class SmoothStepEdge extends BuiltInEdge {}
