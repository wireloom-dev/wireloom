import { Component, ViewEncapsulation, inject, signal } from '@angular/core';
import {
  FlowAnnouncer,
  FlowOptions,
  WlEdge,
  WlEdgeLayer,
  WlFlow,
  WlHandle,
  WlNode,
  WlPane,
  WlViewport,
  injectFlowEvent,
} from '@wireloom/primitives';

/** What the kit brings and a headless flow writes itself: the descriptions and the region that is read aloud. */
@Component({
  selector: 'app-flow-announcements',
  template: `
    <p id="node-help" hidden>{{ messages()['node.a11yDescription.keyboardDisabled'] }}</p>
    <p id="edge-help" hidden>{{ messages()['edge.a11yDescription.default'] }}</p>
    <div class="spoken" aria-live="assertive" aria-atomic="true">{{ silent() ? '' : message() }}</div>
  `,
  encapsulation: ViewEncapsulation.None,
  styles: `
    /* Read aloud and not seen. display: none would silence it. */
    .spoken {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(100%);
    }
  `,
})
export class FlowAnnouncements {
  private readonly announcer = inject(FlowAnnouncer);
  protected readonly messages = this.announcer.messages;
  /** Moves with the arrow keys are announced by the primitives. */
  protected readonly message = this.announcer.message;
  protected readonly silent = inject(FlowOptions).get('disableKeyboardA11y');

  constructor() {
    injectFlowEvent('delete', ({ nodes, edges }) => {
      this.announcer.announce(
        this.messages()['delete.ariaLiveMessage']({ nodes: nodes.length, edges: edges.length }),
      );
    });
  }
}

interface Task {
  id: string;
  title: string;
  position: { x: number; y: number };
}

@Component({
  selector: 'app-accessible-headless-flow',
  imports: [FlowAnnouncements, WlEdge, WlEdgeLayer, WlFlow, WlHandle, WlNode, WlPane, WlViewport],
  template: `
    <div wlFlow class="board" role="application" aria-label="Tasks">
      <app-flow-announcements />
      <div wlPane></div>
      <div wlViewport>
        <svg wlEdgeLayer>
          <g
            wlEdge
            id="design-build"
            source="design"
            target="build"
            tabindex="0"
            role="group"
            aria-label="From Design to Build"
            aria-roledescription="dependency"
            aria-describedby="edge-help"
            #edge="wlEdge"
          >
            <path fill="none" stroke="CanvasText" [attr.d]="edge.path()" />
          </g>
        </svg>
        @for (task of tasks(); track task.id) {
          <div
            wlNode
            class="task"
            tabindex="0"
            role="group"
            aria-roledescription="task"
            aria-describedby="node-help"
            [attr.aria-label]="task.title"
            [id]="task.id"
            [position]="task.position"
            (positionChange)="move(task.id, $event)"
          >
            {{ task.title }}
            <i wlHandle type="target" position="left"></i>
            <i wlHandle type="source" position="right"></i>
          </div>
        }
      </div>
    </div>
  `,
  encapsulation: ViewEncapsulation.None,
  styles: `
    .board {
      height: 100vh;
    }

    .task {
      padding: 8px;
      border: 1px solid CanvasText;
      background: Canvas;
      color: CanvasText;
    }

    .task:focus-visible,
    .board [wlEdge]:focus-visible {
      outline: 2px solid Highlight;
      outline-offset: 2px;
    }
  `,
})
export class AccessibleHeadlessFlow {
  protected readonly tasks = signal<Task[]>([
    { id: 'design', title: 'Design', position: { x: 100, y: 100 } },
    { id: 'build', title: 'Build', position: { x: 340, y: 180 } },
  ]);

  protected move(id: string, position: Task['position']): void {
    this.tasks.update((tasks) => tasks.map((task) => (task.id === id ? { ...task, position } : task)));
  }
}
