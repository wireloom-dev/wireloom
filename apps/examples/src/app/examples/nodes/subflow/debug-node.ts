import { Component, input } from '@angular/core';
import { Handle, injectInternalNode } from '@wireloom/core';

/** A node that says where it is: in the flow, inside its parent, and how high it is stacked. */
@Component({
  selector: 'app-debug-node',
  imports: [Handle],
  template: `
    <wl-handle type="target" position="top" />
    <div class="debug-id">{{ id() }}</div>
    <div class="debug-info">
      x:{{ positionAbsoluteX().toFixed(0) }} y:{{ positionAbsoluteY().toFixed(0) }} z:{{ zIndex() }}
    </div>
    <div class="debug-info">x:{{ node()?.position?.x?.toFixed(0) }} y:{{ node()?.position?.y?.toFixed(0) }}</div>
    <wl-handle type="source" position="bottom" />
  `,
})
export class DebugNode {
  readonly id = input.required<string>();
  readonly zIndex = input(0);
  readonly positionAbsoluteX = input(0);
  readonly positionAbsoluteY = input(0);

  protected readonly node = injectInternalNode(this.id);
}
