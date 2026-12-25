import { Component, ViewEncapsulation, signal } from '@angular/core';
import { injectFlow } from '@wireloom/core';

/** Asks the flow what overlaps what, and prints the answers. */
@Component({
  selector: 'app-intersection-origin-node',
  template: `
    <button type="button" class="nodrag" data-testid="check-intersections" (click)="check()">
      Check intersections
    </button>
    <output data-testid="intersection-result">{{ result() }}</output>
  `,
  encapsulation: ViewEncapsulation.None,
  // WebKit has a light text on a light face for a plain button in dark mode.
  styles: `
    app-intersection-origin-node button {
      border: 1px solid;
      background: light-dark(#eee, #333);
      color: light-dark(#111, #eee);
    }
  `,
})
export class IntersectionOriginNode {
  private readonly flow = injectFlow();
  protected readonly result = signal('');

  protected check(): void {
    const { flow } = this;
    const root = flow.getNode('root');
    const ownOrigin = flow.getNode('own-origin');
    const child = flow.getNode('child');
    if (!root || !ownOrigin || !child) throw new Error('The page has lost a node.');
    const area = { x: 55, y: 55, width: 5, height: 5 };

    this.result.set(
      JSON.stringify({
        rootObject: flow.isNodeIntersecting(root, area),
        rootId: flow.isNodeIntersecting({ id: root.id }, area),
        explicitTargets: flow.getIntersectingNodes(area, true, [root]).map((node) => node.id),
        implicitTargets: flow.getIntersectingNodes(area).map((node) => node.id),
        ownOrigin: flow.isNodeIntersecting(ownOrigin, { x: 295, y: 295, width: 2, height: 2 }),
        child: flow.isNodeIntersecting(child, { x: 426, y: 426, width: 5, height: 5 }),
      }),
    );
  }
}
