import { Component, DestroyRef, ViewEncapsulation, inject, signal } from '@angular/core';
import { LocalAwareness } from '@wireloom/collab';
import type { Edge, Node } from '@wireloom/core';
import { Doc } from 'yjs';
import { connect } from '../local-network';
import { SharedFlow } from '../shared-flow';

/** Somebody with a document of their own, and a flow that shows it. */
class Client {
  readonly doc = new Doc();
  readonly awareness = new LocalAwareness(this.doc.clientID);
  readonly nodes = signal<Node[]>([
    { id: 'idea', position: { x: 40, y: 80 }, data: { label: 'Idea' } },
    { id: 'plan', position: { x: 220, y: 180 }, data: { label: 'Plan' } },
    { id: 'work', position: { x: 60, y: 280 }, data: { label: 'Work' } },
  ]);
  readonly edges = signal<Edge[]>([{ id: 'idea-plan', source: 'idea', target: 'plan' }]);

  constructor(
    readonly name: string,
    readonly color: string,
  ) {}
}

/**
 * Two people in one diagram, side by side in one page and without a network. Drag a node on one side and watch the
 * other. Take the connection away, change something on both sides, and connect them again: nothing is lost. Undo takes
 * back your own steps only.
 */
@Component({
  selector: 'app-collab-two-clients',
  imports: [SharedFlow],
  template: `<div class="two-clients">
    <label><input type="checkbox" [checked]="online()" (change)="toggle()" /> Connected</label>
    <div class="two-clients-flows">
      @for (client of clients; track client.name) {
        <app-shared-flow
          [name]="client.name"
          [color]="client.color"
          [doc]="client.doc"
          [awareness]="client.awareness"
          [(nodes)]="client.nodes"
          [(edges)]="client.edges"
        />
      }
    </div>
  </div>`,
  styleUrl: './collab-two-clients.css',
  encapsulation: ViewEncapsulation.None,
})
export default class CollabTwoClients {
  private readonly ada = new Client('Ada', '#c2410c');
  private readonly ben = new Client('Ben', '#2563eb');
  protected readonly clients = [this.ada, this.ben] as const;
  protected readonly online = signal(true);
  private disconnect = connect(this.ada, this.ben);

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.disconnect();
    });
  }

  protected toggle(): void {
    if (this.online()) this.disconnect();
    else this.disconnect = connect(this.ada, this.ben);
    this.online.update((online) => !online);
  }
}
