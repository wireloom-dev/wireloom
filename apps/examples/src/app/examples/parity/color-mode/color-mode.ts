import { DOCUMENT, Component, inject, signal } from '@angular/core';
import { Panel, Position, Wireloom, type ColorMode, type Edge, type Node } from '@wireloom/core';
import { Background } from '@wireloom/core/background';
import { Controls } from '@wireloom/core/controls';
import { MiniMap } from '@wireloom/core/minimap';

const sides = { sourcePosition: Position.Right, targetPosition: Position.Left };

/** Port of upstream's `ColorMode`: the colour mode of the page, and the one of the flow over it. */
@Component({
  selector: 'app-color-mode',
  imports: [Background, Controls, MiniMap, Panel, Wireloom],
  template: `
    <wire-loom [(nodes)]="nodes" [(edges)]="edges" [forceColorMode]="forced()" fitView>
      <wl-minimap />
      <wl-background />
      <wl-controls />
      <wl-panel position="top-right">
        <label>
          Page theme (html data-theme)
          <select data-testid="colormode-select" (change)="setPageTheme(page.value)" #page>
            <option value="system">system</option>
            <option value="light">light</option>
            <option value="dark">dark</option>
          </select>
        </label>
        <label>
          Force color mode (flow only)
          <select data-testid="force-colormode-select" (change)="force(flow.value)" #flow>
            <option value="none">none</option>
            <option value="light">light</option>
            <option value="dark">dark</option>
          </select>
        </label>
      </wl-panel>
    </wire-loom>
  `,
})
export default class ColorModeExample {
  private readonly html = inject(DOCUMENT).documentElement;

  protected readonly forced = signal<ColorMode | undefined>(undefined);
  protected readonly nodes = signal<Node[]>([
    { id: 'A', type: 'input', position: { x: 0, y: 150 }, data: { label: 'A' }, ...sides },
    { id: 'B', position: { x: 250, y: 0 }, data: { label: 'B' }, ...sides },
    { id: 'C', position: { x: 250, y: 150 }, data: { label: 'C' }, ...sides },
    { id: 'D', position: { x: 250, y: 300 }, data: { label: 'D' }, ...sides },
  ]);
  protected readonly edges = signal<Edge[]>([
    { id: 'A-B', source: 'A', target: 'B' },
    { id: 'A-C', source: 'A', target: 'C' },
    { id: 'A-D', source: 'A', target: 'D' },
  ]);

  protected setPageTheme(theme: string): void {
    if (theme === 'system') this.html.removeAttribute('data-theme');
    else this.html.setAttribute('data-theme', theme);
  }

  protected force(mode: string): void {
    this.forced.set(mode === 'light' || mode === 'dark' ? mode : undefined);
  }
}
