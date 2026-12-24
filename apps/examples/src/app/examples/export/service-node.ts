import { Component, computed, input } from '@angular/core';
import { Handle, injectFlow, type Node } from '@wireloom/core';

/** What a service node shows. */
export interface Service extends Record<string, unknown> {
  name: string;
  kind: 'app' | 'store';
  running: boolean;
}

/** A card with what a picture has to copy: a shadow, a stripe from the style sheet, an icon, and fields with a state. */
@Component({
  selector: 'app-service-node',
  imports: [Handle],
  template: `
    <wl-handle type="target" position="left" />
    <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
      @if (data().kind === 'store') {
        <path d="M4 6c0-4 16-4 16 0v12c0 4-16 4-16 0zM4 6c0 4 16 4 16 0" />
      } @else {
        <rect x="3" y="4" width="18" height="16" rx="3" />
        <path d="M3 9h18" />
      }
    </svg>
    <input
      #name
      class="service-name nodrag"
      [attr.aria-label]="'Name of ' + id()"
      [value]="data().name"
      (input)="change({ name: name.value })"
    />
    <label class="nodrag">
      <input #running type="checkbox" [checked]="data().running" (change)="change({ running: running.checked })" />
      {{ state() }}
    </label>
    <wl-handle type="source" position="right" />
  `,
  host: { class: 'service', '[class.store]': `data().kind === 'store'` },
})
export class ServiceNode {
  readonly id = input.required<string>();
  readonly data = input.required<Service>();
  private readonly flow = injectFlow<Node<Service>>();

  protected readonly state = computed(() => (this.data().running ? 'running' : 'stopped'));

  protected change(data: Partial<Service>): void {
    this.flow.updateNodeData(this.id(), data);
  }
}
