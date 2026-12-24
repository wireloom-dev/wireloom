import { Component, ViewEncapsulation, computed, input } from '@angular/core';
import type { FlowRuntime } from '@wireloom/primitives';
import { look } from './look';

const rounded = (value: number): string => String(Math.round(value * 1000) / 1000);

/**
 * What the flow shows of itself.
 *
 * @internal
 */
@Component({
  selector: 'wl-devtools-viewport',
  encapsulation: ViewEncapsulation.None,
  template: `<table [style]="look.table" aria-label="Viewport">
    <tbody>
      @for (row of rows(); track row[0]) {
        <tr>
          <th scope="row" [style]="look.head">{{ row[0] }}</th>
          <td [style]="look.cell">{{ row[1] }}</td>
        </tr>
      }
    </tbody>
  </table>`,
})
export class ViewportTab {
  readonly runtime = input.required<FlowRuntime>();

  protected readonly look = look;
  protected readonly rows = computed((): readonly (readonly [string, string])[] => {
    const { viewport, nodes, edges } = this.runtime();
    const { x, y, zoom } = viewport.viewport();
    const { width, height } = viewport.size();
    return [
      ['x', rounded(x)],
      ['y', rounded(y)],
      ['Zoom', rounded(zoom)],
      ['Size', `${rounded(width)} × ${rounded(height)} px`],
      [
        'Shows',
        `from ${rounded(-x / zoom)}, ${rounded(-y / zoom)} to ${rounded((width - x) / zoom)}, ${rounded((height - y) / zoom)}`,
      ],
      ['Ready', viewport.initialized() ? 'yes' : 'no'],
      ['Nodes measured', nodes.nodesInitialized() ? 'all' : 'not all'],
      [
        'Nodes',
        `${String(nodes.ids().length)}, ${String(nodes.selectedIds().length)} selected, ${String(nodes.hiddenIds().length)} hidden`,
      ],
      ['Edges', `${String(edges.ids().length)}, ${String(edges.selectedIds().length)} selected`],
    ];
  });
}
