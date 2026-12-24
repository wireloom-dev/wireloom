import { Component, computed, input } from '@angular/core';
import { getBezierPath } from '@wireloom/core';

/** The look of the edge type `default`. Declared inputs get the values of the edge. */
@Component({
  selector: 'g[appDashedEdge]',
  template: `<svg:path [attr.d]="path()" fill="none" stroke="red" stroke-width="3" stroke-dasharray="5,5" />`,
})
export class DashedEdge {
  readonly sourceX = input.required<number>();
  readonly sourceY = input.required<number>();
  readonly targetX = input.required<number>();
  readonly targetY = input.required<number>();

  protected readonly path = computed(
    () =>
      getBezierPath({
        sourceX: this.sourceX(),
        sourceY: this.sourceY(),
        targetX: this.targetX(),
        targetY: this.targetY(),
      })[0],
  );
}
