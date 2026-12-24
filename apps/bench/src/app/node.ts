import { Component, input } from '@angular/core';
import { Handle } from '@wireloom/core';
import type { BenchData } from '../shared/graph';

/** The node of every scenario: a component type that reads its data and nothing else, as `BenchNode` of the React app. */
@Component({
  selector: 'app-node',
  imports: [Handle],
  template: `
    <wl-handle type="target" position="top" />
    {{ data().label }}
    <wl-handle type="source" position="bottom" />
  `,
  host: { class: 'bench-node', style: 'display: block' },
})
export class BenchNode {
  readonly data = input.required<BenchData>();
}
