import { Component, signal } from '@angular/core';
import { Wireloom, type Connection, type Edge, type Node } from '@wireloom/core';
import { Background } from '@wireloom/core/background';
import { Controls } from '@wireloom/core/controls';

@Component({
  selector: 'app-editor',
  imports: [Background, Controls, Wireloom],
  template: `
    <div style="height: 100vh">
      <wire-loom [(nodes)]="nodes" [(edges)]="edges" fitView (connect)="remember($event)">
        <wl-background variant="dots" />
        <wl-controls />
      </wire-loom>
    </div>
  `,
})
export class Editor {
  protected readonly nodes = signal<Node[]>([
    { id: 'a', position: { x: 0, y: 0 }, data: { label: 'Hello' } },
    { id: 'b', position: { x: 220, y: 80 }, data: { label: 'World' } },
  ]);
  protected readonly edges = signal<Edge[]>([{ id: 'a-b', source: 'a', target: 'b' }]);
  protected readonly last = signal<Connection | undefined>(undefined);

  protected remember(connection: Connection): void {
    this.last.set(connection);
  }
}
