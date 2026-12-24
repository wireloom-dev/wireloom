import { Component, ViewEncapsulation } from '@angular/core';
import { BuiltInEdge } from './built-in-edge';

/** An edge as a bezier curve: the type `default`. */
@Component({
  selector: 'g[wlBezierEdge]',
  template: '',
  encapsulation: ViewEncapsulation.None,
})
export class BezierEdge extends BuiltInEdge {}
