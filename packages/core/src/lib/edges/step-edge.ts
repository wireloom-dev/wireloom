import { Component, ViewEncapsulation } from '@angular/core';
import { BuiltInEdge } from './built-in-edge';

/** An edge of straight lines with sharp corners: the type `step`. */
@Component({
  selector: 'g[wlStepEdge]',
  template: '',
  encapsulation: ViewEncapsulation.None,
})
export class StepEdge extends BuiltInEdge {}
