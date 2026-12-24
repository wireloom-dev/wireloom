import { Component, ViewEncapsulation, inject, signal } from '@angular/core';
import type { Connection } from '@wireloom/kernel';
import {
  WlConnectionLine,
  WlEdge,
  WlEdgeLayer,
  WlFlow,
  WlHandle,
  WlNode,
  WlPane,
  WlPortal,
  WlPortalOutlet,
  WlReconnectAnchor,
  WlViewport,
  type ReconnectEvent,
} from '@wireloom/primitives';

/** What the application knows about a line on the page. */
interface Road {
  readonly id: string;
  readonly from: string;
  readonly to: string;
}

/** An edge with a look of its own: two lines, a label in HTML, and ends that can be dragged to another node. */
@Component({
  selector: 'g[appRoad]',
  imports: [WlPortal, WlReconnectAnchor],
  hostDirectives: [{ directive: WlEdge, inputs: ['id', 'source', 'target', 'type'] }],
  host: { tabindex: '0', '[class.selected]': 'edge.selected()' },
  template: `
    <svg:path class="asphalt" [attr.d]="edge.path()" />
    <svg:path class="line" [attr.d]="edge.path()" />
    @if (edge.endpoints(); as ends) {
      <svg:circle wlReconnectAnchor type="source" r="9" [attr.cx]="ends.sourceX + 14" [attr.cy]="ends.sourceY" />
      <svg:circle wlReconnectAnchor type="target" r="9" [attr.cx]="ends.targetX - 14" [attr.cy]="ends.targetY" />
    }
    <!-- Until both nodes are measured there is no path, and the sign would be at the corner of the flow. -->
    @if (edge.path()) {
      <span *wlPortal="'edge-labels'" class="sign" [style.transform]="place()">{{ edge.id() }}</span>
    }
  `,
})
class RoadView {
  protected readonly edge = inject(WlEdge);

  protected place(): string {
    const { x, y } = this.edge.labelPosition();
    return `translate(-50%, -50%) translate(${x.toString()}px, ${y.toString()}px)`;
  }
}

/** Edges the application draws itself, from the path and the end points the directive has. */
@Component({
  selector: 'app-declarative-custom-edge',
  imports: [RoadView, WlConnectionLine, WlEdgeLayer, WlFlow, WlHandle, WlNode, WlPane, WlPortalOutlet, WlViewport],
  template: `
    <div wlFlow class="sketch" fitView (connect)="build($event)" (reconnect)="move($event)">
      <div wlPane></div>
      <div wlViewport>
        <svg wlEdgeLayer>
          @for (road of roads(); track road.id) {
            <g appRoad [id]="road.id" [source]="road.from" [target]="road.to" [type]="type()"></g>
          }
          <g wlConnectionLine #line="wlConnectionLine"><path [attr.d]="line.path()" /></g>
        </svg>
        <div wlPortalOutlet="edge-labels"></div>
        @for (town of towns; track town.id) {
          <div wlNode tabindex="0" [id]="town.id" [(position)]="town.position">
            <i wlHandle type="target" position="left"></i>
            {{ town.id }}
            <i wlHandle type="source" position="right"></i>
          </div>
        }
      </div>
      <label class="tools">
        Shape
        <select (change)="type.set(shape.value)" #shape>
          <option value="default">curve</option>
          <option value="straight">straight</option>
          <option value="smoothstep">steps</option>
        </select>
      </label>
    </div>
  `,
  styles: `
    .sketch .wl-edge .asphalt {
      stroke: #445;
      stroke-width: 12;
    }
    .sketch .wl-edge .line {
      stroke: #fff;
      stroke-dasharray: 10 8;
    }
    .sketch .wl-edge.selected .asphalt {
      stroke: #36c;
    }
    .sketch .sign {
      position: absolute;
      padding: 0 6px;
      border-radius: 3px;
      background: #063;
      color: #fff;
      pointer-events: none;
    }
  `,
  styleUrl: '../declarative.css',
  encapsulation: ViewEncapsulation.None,
})
export default class DeclarativeCustomEdge {
  protected readonly towns = [
    { id: 'Ahlen', position: signal({ x: 0, y: 60 }) },
    { id: 'Beckum', position: signal({ x: 340, y: 0 }) },
    { id: 'Celle', position: signal({ x: 340, y: 180 }) },
  ];
  protected readonly roads = signal<readonly Road[]>([{ id: 'A1', from: 'Ahlen', to: 'Beckum' }]);
  protected readonly type = signal('default');
  private built = 1;

  /** The flow says what the user has connected. The edge is there when the template has it. */
  protected build({ source, target }: Connection): void {
    this.built++;
    const road = { id: `A${this.built.toString()}`, from: source, to: target };
    this.roads.update((roads) => [...roads, road]);
  }

  protected move({ oldEdge, newConnection: { source, target } }: ReconnectEvent): void {
    this.roads.update((roads) =>
      roads.map((road) => (road.id === oldEdge.id ? { ...road, from: source, to: target } : road)),
    );
  }
}
