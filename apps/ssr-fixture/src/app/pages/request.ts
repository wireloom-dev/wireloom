import { Component, inject, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { Wireloom, provideWireloom, withDefaults, type Edge } from '@wireloom/core';
import { box, frame } from '../graph';

/** A flow of the one who asks: its name and the number of its nodes are in the address, `ada-3`. */
@Component({
  selector: 'app-request',
  imports: [Wireloom],
  providers: [provideWireloom(withDefaults({ maxZoom: 1 }))],
  template: `
    <div class="frame">
      <wire-loom [(nodes)]="nodes" [(edges)]="edges" [width]="frame.width" [height]="frame.height" fitView />
    </div>
  `,
})
export class Request {
  private readonly parts = (inject(ActivatedRoute).snapshot.paramMap.get('name') ?? '').split('-');
  private readonly ids = Array.from(
    { length: Number(this.parts[1]) },
    (_, at) => `${this.parts[0] ?? ''}-${String(at)}`,
  );

  protected readonly frame = frame;
  protected readonly nodes = signal(this.ids.map((id, at) => box(id, at * 40, at * 80)));
  protected readonly edges = signal<Edge[]>(
    this.ids.slice(1).map((id, at) => ({ id: `to-${id}`, source: this.ids[at] ?? '', target: id })),
  );
}
