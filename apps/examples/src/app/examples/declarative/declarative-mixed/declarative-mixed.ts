import { Component, ViewEncapsulation, input, signal } from '@angular/core';
import type { Node } from '@wireloom/kernel';
import {
  ENTITY_ORIGIN,
  FlowProvider,
  WlEdge,
  WlEdgeLayer,
  WlFlow,
  WlHandle,
  WlNode,
  WlNodesSelection,
  WlPane,
  WlSelectionBox,
  WlViewport,
} from '@wireloom/primitives';

/** The view of a node that comes from the array: it needs the id only, and defines nothing. */
@Component({
  selector: 'app-machine',
  imports: [WlHandle],
  hostDirectives: [{ directive: WlNode, inputs: ['id'] }],
  host: { tabindex: '0' },
  providers: [{ provide: ENTITY_ORIGIN, useValue: 'array' }],
  template: `
    {{ name() }}
    <i wlHandle type="source" position="right"></i>
  `,
})
class Machine {
  readonly name = input.required<string>();
}

/** One flow with nodes from an array, as a server would send them, and nodes the template declares. */
@Component({
  selector: 'app-declarative-mixed',
  imports: [
    FlowProvider,
    Machine,
    WlEdge,
    WlEdgeLayer,
    WlFlow,
    WlHandle,
    WlNode,
    WlNodesSelection,
    WlPane,
    WlSelectionBox,
    WlViewport,
  ],
  template: `
    <wl-flow-provider [initialNodes]="machines">
      <div wlFlow class="sketch" selectionOnDrag [panOnDrag]="[1]" (flowError)="problem.set($event.message)">
        <div wlPane>
          <div wlViewport>
            <svg wlEdgeLayer>
              @for (machine of machines; track machine.id) {
                <g
                  wlEdge
                  tabindex="0"
                  [id]="machine.id + '-report'"
                  [source]="machine.id"
                  target="report"
                  [class.selected]="edge.selected()"
                  #edge="wlEdge"
                >
                  <path [attr.d]="edge.path()" />
                </g>
              }
            </svg>
            @for (machine of machines; track machine.id) {
              <app-machine [id]="machine.id" [name]="machine.data.name" />
            }
            <div wlNode tabindex="0" id="report" [(position)]="report" [(selected)]="chosen">
              <i wlHandle type="target" position="left"></i>
              Report
            </div>
            @if (twice()) {
              <div wlNode tabindex="0" id="press">A second press</div>
            }
          </div>
          <div wlSelectionBox [hidden]="!box.rect()" #box="wlSelectionBox"></div>
          <div wlNodesSelection [hidden]="!selected.active()" #selected="wlNodesSelection"></div>
        </div>
        <div class="tools">
          <button type="button" (click)="twice.set(true)">Declare an id twice</button>
          <output role="status">{{ problem() }}</output>
        </div>
      </div>
    </wl-flow-provider>
  `,
  styleUrl: '../declarative.css',
  encapsulation: ViewEncapsulation.None,
})
export default class DeclarativeMixed {
  protected readonly machines: Node<{ name: string }>[] = [
    { id: 'press', position: { x: 80, y: 80 }, data: { name: 'Press' } },
    { id: 'mill', position: { x: 80, y: 200 }, data: { name: 'Mill' } },
  ];
  protected readonly report = signal({ x: 380, y: 140 });
  protected readonly chosen = signal(false);
  protected readonly twice = signal(false);
  protected readonly problem = signal('');
}
