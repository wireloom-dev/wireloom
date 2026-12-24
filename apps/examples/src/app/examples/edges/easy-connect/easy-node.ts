import { Component, computed, input } from '@angular/core';
import { Handle, injectConnection } from '@wireloom/core';

/**
 * A node that is one big handle: a press on its body starts a connection, and while one is made the other nodes
 * are one big target. The handles lie over the body, so it is dragged by the bar at the top.
 */
@Component({
  selector: 'app-easy-node',
  imports: [Handle],
  template: `
    <div class="grip">move</div>
    <div class="body" [class.target]="isTarget()">
      @if (!connecting()) {
        <wl-handle class="cover" type="source" position="right" />
      }
      @if (!connecting() || isTarget()) {
        <wl-handle class="cover" type="target" position="left" [connectableStart]="false" />
      }
      {{ isTarget() ? 'Drop here' : 'Drag to connect' }}
    </div>
  `,
  styles: `
    .grip {
      padding: 2px;
      border: 2px solid #222138;
      border-radius: 4px 4px 0 0;
      background: #d6d5e6;
      color: #222;
      font-size: 9px;
      text-align: center;
    }
    .body {
      position: relative;
      display: grid;
      place-items: center;
      width: 150px;
      height: 80px;
      border: 3px solid black;
      border-radius: 10px;
      background: #ccd9f6;
      color: #222;
      font-weight: bold;
    }
    .body.target {
      border-style: dashed;
      background: #ffcce3;
    }
    wl-handle.cover {
      position: absolute;
      top: 0;
      left: 0;
      width: 100%;
      height: 100%;
      border: none;
      border-radius: 0;
      transform: none;
      opacity: 0;
    }
  `,
})
export class EasyNode {
  readonly id = input.required<string>();

  private readonly from = injectConnection((connection) => (connection.inProgress ? connection.fromNode.id : null));
  protected readonly connecting = computed(() => this.from() !== null);
  protected readonly isTarget = computed(() => this.connecting() && this.from() !== this.id());
}
