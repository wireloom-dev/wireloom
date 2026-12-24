import { Component, ViewEncapsulation, computed, signal } from '@angular/core';
import { WlEdge, WlEdgeLayer, WlFlow, WlHandle, WlNoDrag, WlNode, WlPane, WlViewport } from '@wireloom/primitives';

/**
 * Nodes that contain forms. While somebody types, the keys belong to the field; `wlNoDrag` gives the mouse to it
 * as well, and the rest of the node still drags.
 */
@Component({
  selector: 'app-declarative-forms',
  imports: [WlEdge, WlEdgeLayer, WlFlow, WlHandle, WlNoDrag, WlNode, WlPane, WlViewport],
  template: `
    <div wlFlow class="sketch" fitView (delete)="gone.set(true)">
      <div wlPane></div>
      <div wlViewport>
        @if (!gone()) {
          <svg wlEdgeLayer>
            <g
              wlEdge
              tabindex="0"
              id="sum"
              source="order"
              target="bill"
              [class.selected]="edge.selected()"
              #edge="wlEdge"
            >
              <path [attr.d]="edge.path()" />
            </g>
          </svg>
          <form wlNode tabindex="0" id="order" [(position)]="order" [(selected)]="chosen">
            <b>Order</b>
            <fieldset wlNoDrag>
              <label>Name <input [value]="name()" (input)="name.set(who.value)" #who /></label>
              <label>
                Size
                <select (change)="price.set(+size.value)" #size>
                  <option value="3">small</option>
                  <option value="4">large</option>
                </select>
              </label>
              <label>Note <textarea rows="2"></textarea></label>
            </fieldset>
            <i wlHandle type="source" position="right"></i>
          </form>
        }
        <div wlNode tabindex="0" id="bill" [(position)]="bill" deletable="false">
          <i wlHandle type="target" position="left"></i>
          {{ text() }}
        </div>
      </div>
    </div>
    <output hidden>{{ order().x }},{{ order().y }}</output>
  `,
  styles: `
    .sketch fieldset {
      display: grid;
      gap: 6px;
      border: 0;
      padding: 8px 0 0;
    }
  `,
  styleUrl: '../declarative.css',
  encapsulation: ViewEncapsulation.None,
})
export default class DeclarativeForms {
  protected readonly order = signal({ x: 0, y: 0 });
  protected readonly bill = signal({ x: 360, y: 60 });
  protected readonly chosen = signal(false);
  protected readonly gone = signal(false);
  protected readonly name = signal('Ada');
  protected readonly price = signal(3);
  protected readonly text = computed(() => `${this.name() || 'Nobody'} pays ${this.price().toString()} euros`);
}
