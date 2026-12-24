import { Component, ViewEncapsulation, computed, signal } from '@angular/core';
import { Wireloom, Panel, injectFlow, provideFlow, type Edge, type Node, type Viewport } from '@wireloom/core';
import { Background } from '@wireloom/core/background';
import { Controls } from '@wireloom/core/controls';
import { MiniMap } from '@wireloom/core/minimap';

/**
 * The application owns the viewport. It has two, and binds the one in use: `[viewport]` and
 * `(viewportChange)`, the two halves of `[(viewport)]`. Each keeps its own place while the other is shown.
 */
@Component({
  selector: 'app-basics-controlled-viewport',
  imports: [Background, Controls, MiniMap, Panel, Wireloom],
  providers: [provideFlow()],
  template: `
    <div class="basics">
      <wire-loom [(nodes)]="nodes" [(edges)]="edges" [viewport]="viewport()" (viewportChange)="remember($event)">
        <wl-panel position="top-left" class="buttons">
          <button type="button" (click)="moveDown()">update viewport</button>
          <button type="button" (click)="fit()">fitView</button>
          <button type="button" (click)="toggle()">toggle viewport</button>
          <output class="readout">
            viewport {{ active() + 1 }}: {{ viewport().x.toFixed(0) }}, {{ viewport().y.toFixed(0) }},
            {{ viewport().zoom.toFixed(2) }}
          </output>
        </wl-panel>
        <wl-minimap />
        <wl-background />
        <wl-controls />
      </wire-loom>
    </div>
  `,
  styleUrl: '../basics.css',
  encapsulation: ViewEncapsulation.None,
})
export default class ControlledViewport {
  private readonly flow = injectFlow();

  private readonly viewports = signal<readonly Viewport[]>([
    { x: 0, y: 0, zoom: 1 },
    { x: 100, y: 100, zoom: 1.5 },
  ]);
  protected readonly active = signal(0);
  protected readonly viewport = computed(() => this.viewports()[this.active()] ?? { x: 0, y: 0, zoom: 1 });

  protected readonly nodes = signal<Node[]>([
    {
      id: '1a',
      type: 'input',
      data: { label: 'Node 1' },
      position: { x: 250, y: 5 },
      className: 'light',
      ariaLabel: 'Input Node 1',
    },
    {
      id: '2a',
      data: { label: 'Node 2' },
      position: { x: 100, y: 100 },
      className: 'light',
      ariaLabel: 'Default Node 2',
    },
    { id: '3a', data: { label: 'Node 3' }, position: { x: 400, y: 100 }, className: 'light' },
    { id: '4a', data: { label: 'Node 4' }, position: { x: 400, y: 200 }, className: 'light' },
  ]);
  protected readonly edges = signal<Edge[]>([
    { id: 'e1-2', source: '1a', target: '2a' },
    { id: 'e1-3', source: '1a', target: '3a' },
  ]);

  protected remember(viewport: Viewport): void {
    const active = this.active();
    this.viewports.update((all) => all.map((old, index) => (index === active ? viewport : old)));
  }

  protected moveDown(): void {
    this.remember({ ...this.viewport(), y: this.viewport().y + 10 });
  }

  protected fit(): void {
    void this.flow.fitView();
  }

  protected toggle(): void {
    this.active.update((active) => 1 - active);
  }
}
