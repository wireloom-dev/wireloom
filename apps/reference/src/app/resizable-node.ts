import { Component, computed, input } from '@angular/core';
import { Handle } from '@wireloom/core';
import { NodeResizer } from '@wireloom/core/node-resizer';
import { details } from '../shared/details';
import { current, recorder } from './session';

/** A node somebody can resize. */
@Component({
  selector: 'app-resizable-node',
  imports: [Handle, NodeResizer],
  template: `
    <wl-node-resizer
      [minWidth]="limits().minWidth"
      [minHeight]="limits().minHeight"
      [maxWidth]="limits().maxWidth"
      [maxHeight]="limits().maxHeight"
      [keepAspectRatio]="limits().keepAspectRatio"
      (resizeStart)="log('resizeStart', $event.params)"
      (resize)="log('resize', $event.params)"
      (resizeEnd)="log('resizeEnd', $event.params)"
    />
    <wl-handle type="target" position="left" />
    {{ data().label }}
    <wl-handle type="source" position="right" />
  `,
  host: { class: 'fixture-node', style: 'display: block' },
})
export class ResizableNode {
  readonly data = input.required<{ label: string }>();

  protected readonly limits = computed(() => ({
    minWidth: 10,
    minHeight: 10,
    maxWidth: Number.MAX_VALUE,
    maxHeight: Number.MAX_VALUE,
    keepAspectRatio: false,
    ...current().resizer,
  }));

  protected log(name: string, params: Parameters<typeof details.resize>[0]): void {
    recorder.log(name, details.resize(params));
  }
}
