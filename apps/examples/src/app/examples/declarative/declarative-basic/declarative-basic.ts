import { Component, ViewEncapsulation, signal } from '@angular/core';
import {
  WlEdge,
  WlEdgeLayer,
  WlFlow,
  WlHandle,
  WlNode,
  WlPane,
  WlViewport,
  injectFlowCommands,
} from '@wireloom/primitives';

/** The buttons of a flow. Inside the flow, they find it by themselves. */
@Component({
  selector: 'app-flow-buttons',
  template: `
    <button type="button" (click)="commands.execute('viewport.zoomIn')">Zoom in</button>
    <button type="button" (click)="commands.execute('viewport.fitView')">Fit view</button>
  `,
})
export class FlowButtons {
  protected readonly commands = injectFlowCommands();
}

/**
 * Nodes and edges as elements of the template. The application keeps a position, and nothing else.
 * The elements are the application's, so it says that the keyboard reaches them: `tabindex`.
 */
@Component({
  selector: 'app-declarative-basic',
  imports: [FlowButtons, WlEdge, WlEdgeLayer, WlFlow, WlHandle, WlNode, WlPane, WlViewport],
  template: `
    <div wlFlow class="sketch" fitView>
      <div wlPane></div>
      <div wlViewport>
        <svg wlEdgeLayer>
          <g
            wlEdge
            tabindex="0"
            id="water-tea"
            source="water"
            target="tea"
            [class.selected]="first.selected()"
            #first="wlEdge"
          >
            <path [attr.d]="first.path()" />
          </g>
          <g
            wlEdge
            tabindex="0"
            id="tea-cup"
            source="tea"
            target="cup"
            [class.selected]="second.selected()"
            #second="wlEdge"
          >
            <path [attr.d]="second.path()" />
          </g>
        </svg>
        <div wlNode tabindex="0" id="water" [(position)]="water">
          Boil water
          <i wlHandle type="source" position="right"></i>
        </div>
        <div wlNode tabindex="0" id="tea" [(position)]="tea">
          Add tea
          <i wlHandle type="target" position="left"></i>
          <i wlHandle type="source" position="right"></i>
        </div>
        <div wlNode tabindex="0" id="cup" [(position)]="cup">
          Fill a cup
          <i wlHandle type="target" position="left"></i>
        </div>
      </div>
      <app-flow-buttons class="tools" />
    </div>
    <output hidden>{{ water().x }},{{ water().y }}</output>
  `,
  styleUrl: '../declarative.css',
  encapsulation: ViewEncapsulation.None,
})
export default class DeclarativeBasic {
  protected readonly water = signal({ x: 0, y: 0 });
  protected readonly tea = signal({ x: 220, y: 80 });
  protected readonly cup = signal({ x: 440, y: 0 });
}
