import { Component, ViewEncapsulation, type Signal } from '@angular/core';
import type { EdgePathResult } from '@wireloom/kernel';
import { BaseEdge } from './base-edge';
import { BuiltInEdge } from './built-in-edge';
import { drawEdge } from './draw-edge';

/** An edge of straight lines with round corners: the type `smoothstep`. */
@Component({
  selector: 'g[wlSmoothStepEdge]',
  imports: [BaseEdge],
  templateUrl: './built-in-edge.html',
  encapsulation: ViewEncapsulation.None,
})
export class SmoothStepEdge extends BuiltInEdge {
  /** The path and the label position between the end points. */
  protected readonly line: Signal<EdgePathResult> = drawEdge(this, 'smoothstep');
}
