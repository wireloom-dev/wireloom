import { Component, signal } from '@angular/core';
import { WlEdge, WlEdgeLayer, WlFlow, WlHandle, WlNode, WlPane, WlViewport } from '@wireloom/primitives';

interface Task {
  id: string;
  title: string;
  position: { x: number; y: number };
}

@Component({
  selector: 'app-board',
  imports: [WlEdge, WlEdgeLayer, WlFlow, WlHandle, WlNode, WlPane, WlViewport],
  // The flow needs `@wireloom/primitives/styles/primitives.css`; everything you see is your own CSS.
  template: `
    <div wlFlow class="board" fitView>
      <div wlPane></div>
      <div wlViewport>
        <svg wlEdgeLayer>
          <g wlEdge id="design-build" source="design" target="build" #edge="wlEdge">
            <path [attr.d]="edge.path()" />
          </g>
        </svg>
        @for (task of tasks(); track task.id) {
          <article wlNode tabindex="0" [id]="task.id" [position]="task.position" (positionChange)="move(task.id, $event)">
            {{ task.title }}
            <i wlHandle type="target" position="left"></i>
            <i wlHandle type="source" position="right"></i>
          </article>
        }
      </div>
    </div>
  `,
})
export class Board {
  protected readonly tasks = signal<Task[]>([
    { id: 'design', title: 'Design', position: { x: 0, y: 0 } },
    { id: 'build', title: 'Build', position: { x: 240, y: 80 } },
  ]);

  protected move(id: string, position: Task['position']): void {
    this.tasks.update((tasks) => tasks.map((task) => (task.id === id ? { ...task, position } : task)));
  }
}
