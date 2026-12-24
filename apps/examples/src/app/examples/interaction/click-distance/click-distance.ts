import { Component, signal } from '@angular/core';
import { Panel, Wireloom, type Edge, type Node } from '@wireloom/core';

/**
 * `paneDragThreshold` is how far the pointer may move on the pane and still count as a click. Below it the press
 * is a `(paneClick)`, above it the view is panned.
 */
@Component({
  selector: 'app-click-distance',
  imports: [Panel, Wireloom],
  template: `
    <wire-loom
      [(nodes)]="nodes"
      [(edges)]="edges"
      [paneDragThreshold]="threshold()"
      (paneClick)="clicks.set(clicks() + 1)"
    >
      <wl-panel position="top-right">
        <label>
          pane drag threshold: {{ threshold() }}
          <input type="range" min="0" max="100" [value]="threshold()" (input)="threshold.set(+range.value)" #range />
        </label>
        <output>pane clicks: {{ clicks() }}</output>
      </wl-panel>
    </wire-loom>
  `,
  styles: `
    label,
    output {
      display: block;
    }
  `,
})
export default class ClickDistance {
  protected readonly threshold = signal(0);
  protected readonly clicks = signal(0);
  protected readonly nodes = signal<Node[]>([
    { id: '1a', type: 'input', data: { label: 'Node 1' }, position: { x: 250, y: 5 }, ariaLabel: 'Input Node 1' },
    { id: '2a', data: { label: 'Node 2' }, position: { x: 100, y: 100 }, ariaLabel: 'Default Node 2' },
    { id: '3a', data: { label: 'Node 3' }, position: { x: 400, y: 100 } },
    { id: '4a', data: { label: 'Node 4' }, position: { x: 400, y: 200 } },
  ]);
  protected readonly edges = signal<Edge[]>([
    { id: 'e1-2', source: '1a', target: '2a' },
    { id: 'e1-3', source: '1a', target: '3a' },
  ]);
}
