import { Component, ViewEncapsulation, input, model, signal } from '@angular/core';
import {
  WlEdge,
  WlEdgeLayer,
  WlFlow,
  WlHandle,
  WlNoDrag,
  WlNode,
  WlPane,
  WlViewport,
  injectNodeContext,
  injectNodeId,
} from '@wireloom/primitives';

/** A part of a card that knows which node it is in. */
@Component({ selector: 'app-place', template: '{{ id() }} is at {{ place() }}' })
class Place {
  protected readonly id = injectNodeId();
  private readonly node = injectNodeContext();

  protected place(): string {
    return [this.node.positionAbsoluteX(), this.node.positionAbsoluteY()].map(Math.round).join(', ');
  }
}

/** A component that is a node: the host directive makes it one, and the handles are in its template. */
@Component({
  selector: 'app-color-card',
  imports: [Place, WlHandle, WlNoDrag],
  hostDirectives: [
    {
      directive: WlNode,
      inputs: ['id', 'position', 'selected'],
      outputs: ['positionChange', 'selectedChange'],
    },
  ],
  template: `
    <i wlHandle type="target" position="left"></i>
    <label>
      {{ label() }}
      <input type="color" wlNoDrag [value]="color()" (input)="color.set(picker.value)" #picker />
    </label>
    <br />
    <small><app-place /></small>
    <i wlHandle type="source" position="right"></i>
  `,
  host: { tabindex: '0', '[style.border-left]': '"8px solid " + color()' },
})
class ColorCard {
  readonly label = input.required<string>();
  readonly color = model.required<string>();
}

/** Components of the application as nodes, with inputs of their own beside the ones of the node. */
@Component({
  selector: 'app-declarative-components',
  imports: [ColorCard, WlEdge, WlEdgeLayer, WlFlow, WlPane, WlViewport],
  template: `
    <div wlFlow class="sketch" fitView>
      <div wlPane></div>
      <div wlViewport>
        <svg wlEdgeLayer>
          <g
            wlEdge
            tabindex="0"
            id="mix"
            source="paint"
            target="wall"
            [class.selected]="edge.selected()"
            #edge="wlEdge"
          >
            <path [attr.d]="edge.path()" />
          </g>
        </svg>
        <app-color-card id="paint" label="Paint" [(position)]="paint" [(selected)]="chosen" [(color)]="color" />
        <app-color-card id="wall" label="Wall" [(position)]="wall" [(color)]="color" />
      </div>
      <p class="tools">{{ chosen() ? 'The paint is selected.' : 'The paint is not selected.' }}</p>
    </div>
  `,
  styleUrl: '../declarative.css',
  encapsulation: ViewEncapsulation.None,
})
export default class DeclarativeComponents {
  protected readonly paint = signal({ x: 0, y: 0 });
  protected readonly wall = signal({ x: 320, y: 100 });
  protected readonly chosen = signal(false);
  protected readonly color = signal('#cc3366');
}
