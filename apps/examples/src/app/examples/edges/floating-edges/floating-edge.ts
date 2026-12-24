import { Component, computed } from '@angular/core';
import { BaseEdge, getBezierPath, injectEdgeContext, injectInternalNode } from '@wireloom/core';
import { floatingEnds, rectOf } from '../floating';

/** An edge that reads the two nodes it connects and draws itself between their borders. */
@Component({
  selector: 'g[appFloatingEdge]',
  imports: [BaseEdge],
  template: `
    @if (path(); as path) {
      <svg:g wlBaseEdge [path]="path" />
    }
  `,
})
export class FloatingEdge {
  private readonly edge = injectEdgeContext();
  private readonly source = injectInternalNode(this.edge.source);
  private readonly target = injectInternalNode(this.edge.target);

  protected readonly path = computed(() => {
    const [source, target] = [this.source(), this.target()];
    return source && target ? getBezierPath(floatingEnds(rectOf(source), rectOf(target)))[0] : undefined;
  });
}
