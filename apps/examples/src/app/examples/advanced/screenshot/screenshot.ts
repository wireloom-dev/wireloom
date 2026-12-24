import { Component, ViewEncapsulation, signal } from '@angular/core';
import { Wireloom, type Edge, type Node } from '@wireloom/core';
import { ScreenshotPanel } from './screenshot-panel';

/**
 * Turns a flow into an image. It is drawn from the document as SVG, a stand-in for a library that would copy
 * what is on the screen.
 */
@Component({
  selector: 'app-advanced-screenshot',
  imports: [ScreenshotPanel, Wireloom],
  template: `
    <div class="advanced shot-page">
      <wire-loom fitView [(nodes)]="nodes" [(edges)]="edges">
        <app-screenshot-panel />
      </wire-loom>
    </div>
  `,
  styles: `
    .shot-page .shot {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 4px;
    }
    .shot-page .shot img {
      max-width: 240px;
      border: 1px solid #ddd;
    }
  `,
  styleUrl: '../advanced.css',
  encapsulation: ViewEncapsulation.None,
})
export default class Screenshot {
  protected readonly nodes = signal<Node[]>([
    { id: '1', type: 'input', data: { label: 'Node 1' }, position: { x: 250, y: 5 } },
    { id: '2', data: { label: 'Node 2' }, position: { x: 100, y: 100 } },
    { id: '3', data: { label: 'Node 3' }, position: { x: 400, y: 100 } },
    { id: '4', data: { label: 'Node 4' }, position: { x: 400, y: 200 } },
  ]);
  protected readonly edges = signal<Edge[]>([
    { id: 'e1-2', source: '1', target: '2', animated: true },
    { id: 'e1-3', source: '1', target: '3' },
  ]);
}
