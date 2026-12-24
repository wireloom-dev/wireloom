import { Component, ViewEncapsulation } from '@angular/core';
import { BuiltInEdge } from './built-in-edge';

/** An edge as one straight line: the type `straight`. */
@Component({
  selector: 'g[wlStraightEdge]',
  template: '',
  encapsulation: ViewEncapsulation.None,
})
export class StraightEdge extends BuiltInEdge {}
