import { Component, computed } from '@angular/core';
import { BaseEdge, EdgeLabelRenderer, WlNoPan, getSmoothStepPath, injectEdgeContext, injectFlow } from '@wireloom/core';

/** An edge with a button in its middle. It puts a new step between the two that it connects. */
@Component({
  selector: 'g[appInsertEdge]',
  imports: [BaseEdge, EdgeLabelRenderer, WlNoPan],
  template: `
    <svg:g wlBaseEdge [path]="path().path" />
    <wl-edge-label-renderer>
      <button
        type="button"
        class="insert"
        wlNoPan
        aria-label="Insert a step here"
        [style.transform]="'translate(-50%, -50%) translate(' + path().x + 'px, ' + path().y + 'px)'"
        (click)="insert()"
      >
        +
      </button>
    </wl-edge-label-renderer>
  `,
})
export class InsertEdge {
  private readonly edge = injectEdgeContext();
  private readonly flow = injectFlow();

  protected readonly path = computed(() => {
    const [path, x, y] = getSmoothStepPath({ ...this.edge.endpoints(), borderRadius: 22 });
    return { path, x, y };
  });

  protected insert(): void {
    const source = this.edge.source();
    const target = this.edge.target();
    const below = this.flow.getNode(target);
    if (!below) return;
    const id = crypto.randomUUID();
    // Everything from the target on makes room.
    this.flow.setNodes((nodes) => [
      ...nodes.map((node) =>
        node.position.y >= below.position.y
          ? { ...node, position: { x: node.position.x, y: node.position.y + 110 } }
          : node,
      ),
      { id, type: 'step', position: below.position, data: { title: 'New step', line: 'Give it a name' } },
    ]);
    this.flow.setEdges((edges) => [
      ...edges.filter((edge) => edge.id !== this.edge.id()),
      { id: `${source}-${id}`, type: 'insert', source, target: id },
      { id: `${id}-${target}`, type: 'insert', source: id, target },
    ]);
  }
}
