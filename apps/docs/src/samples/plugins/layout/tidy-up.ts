import { Component, signal } from '@angular/core';
import { Panel, Wireloom, provideFlow, type Edge, type Node } from '@wireloom/core';
import { injectAutoLayout } from '@wireloom/layout';
import { dagreEngine } from '@wireloom/layout/dagre';

@Component({
  selector: 'app-tidy-flow',
  imports: [Panel, Wireloom],
  providers: [provideFlow()],
  template: `
    <wire-loom [(nodes)]="nodes" [(edges)]="edges">
      <wl-panel position="top-left">
        <button type="button" [disabled]="layout.running()" (click)="layout.run()">Tidy up</button>
      </wl-panel>
    </wire-loom>
  `,
})
export class TidyFlow {
  protected readonly nodes = signal<Node[]>([
    { id: 'plan', position: { x: 0, y: 0 }, data: { label: 'Plan' } },
    { id: 'build', position: { x: 20, y: 10 }, data: { label: 'Build' } },
    { id: 'test', position: { x: 40, y: 20 }, data: { label: 'Test' } },
  ]);
  protected readonly edges = signal<Edge[]>([
    { id: 'plan-build', source: 'plan', target: 'build' },
    { id: 'plan-test', source: 'plan', target: 'test' },
  ]);
  protected readonly layout = injectAutoLayout({ engine: dagreEngine(), direction: 'LR' });
}
