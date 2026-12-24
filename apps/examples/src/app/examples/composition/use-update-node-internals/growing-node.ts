import { Component, computed, input, signal } from '@angular/core';
import { Handle, injectUpdateNodeInternals } from '@wireloom/core';

/** A node that gets one more source handle with every press, and says so to the flow. */
@Component({
  selector: 'app-growing-node',
  imports: [Handle],
  template: `
    <wl-handle type="target" position="left" />
    <div>output handle count: {{ handles().length }}</div>
    <button type="button" class="nodrag" (click)="add()">add handle</button>
    @for (handle of handles(); track handle) {
      <wl-handle type="source" position="right" [id]="'handle-' + handle" [style.top.px]="10 * handle" />
    }
  `,
  host: { class: 'card' },
})
export class GrowingNode {
  readonly id = input.required<string>();

  private readonly updateNodeInternals = injectUpdateNodeInternals();
  private readonly count = signal(1);

  protected readonly handles = computed(() => Array.from({ length: this.count() }, (_, index) => index));

  protected add(): void {
    this.count.update((count) => count + 1);
    this.updateNodeInternals([this.id()]);
  }
}
