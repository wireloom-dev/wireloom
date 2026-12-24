import { Component, computed, input } from '@angular/core';
import { BaseEdge, getStraightPath, injectInternalNode, type StyleDeclarations } from '@wireloom/core';
import { floatingEnds, rectOf } from '../floating';

/** A straight edge between the borders of its nodes. */
@Component({
  selector: 'g[appStraightFloatingEdge]',
  imports: [BaseEdge],
  template: `
    @if (path(); as path) {
      <svg:g wlBaseEdge [path]="path" [pathStyle]="style()" [markerEnd]="markerEnd()" />
    }
  `,
})
export class StraightFloatingEdge {
  readonly source = input.required<string>();
  readonly target = input.required<string>();
  readonly style = input<StyleDeclarations>();
  readonly markerEnd = input<string>();

  private readonly from = injectInternalNode(this.source);
  private readonly to = injectInternalNode(this.target);

  protected readonly path = computed(() => {
    const [from, to] = [this.from(), this.to()];
    return from && to ? getStraightPath(floatingEnds(rectOf(from), rectOf(to)))[0] : undefined;
  });
}
