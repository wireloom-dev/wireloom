import { Component, ViewEncapsulation } from '@angular/core';
import { BuiltInEdge } from './built-in-edge';

/** An edge as a bezier curve without overshoot: the type `simplebezier`. */
@Component({
  selector: 'g[wlSimpleBezierEdge]',
  template: '',
  encapsulation: ViewEncapsulation.None,
})
export class SimpleBezierEdge extends BuiltInEdge {}
