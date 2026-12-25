import { Component, ViewEncapsulation, signal } from '@angular/core';
import { Panel, Wireloom, injectFlow, provideFlow } from '@wireloom/core';
import { Background } from '@wireloom/core/background';
import { BoardCard, type CardNode } from './board-card';

const card = (
  id: string,
  x: number,
  y: number,
  width: number,
  height: number,
  dye: string,
  text?: string,
): CardNode => ({
  id,
  type: 'card',
  position: { x, y },
  width,
  height,
  data: text === undefined ? { dye } : { dye, text },
});

/** A board of notes and pictures. The selected card has a toolbar, and handles at its edges to resize it. */
@Component({
  selector: 'app-mood-board',
  imports: [Background, Panel, Wireloom],
  providers: [provideFlow()],
  template: `
    <div class="show mood-board">
      <wire-loom
        fitView
        [fitViewOptions]="{ maxZoom: 1.1, padding: { top: '84px', right: '30px', bottom: '30px', left: '30px' } }"
        [minZoom]="0.2"
        [(nodes)]="nodes"
        [nodeTypes]="nodeTypes"
      >
        <wl-background />
        <wl-panel position="top-left">
          <div class="bar">
            <button type="button" class="go" (click)="add('A new note')">Add a note</button>
            <button type="button" (click)="add()">Add a picture</button>
          </div>
        </wl-panel>
      </wire-loom>
    </div>
  `,
  styleUrls: ['../showcase.css', './mood-board.css'],
  encapsulation: ViewEncapsulation.None,
})
export default class MoodBoard {
  private readonly flow = injectFlow<CardNode>();
  protected readonly nodeTypes = { card: BoardCard };
  protected readonly nodes = signal<CardNode[]>([
    card('sky', 0, 0, 300, 220, '#ff6b4f'),
    card('words', 320, 0, 210, 130, '#ffb84d', 'Warm light, long shadows. Late August, not July.'),
    { ...card('sea', 320, 150, 330, 230, '#35cfc9'), selected: true },
    card('cloth', 550, 0, 240, 130, '#a58bff'),
    card('todo', 0, 240, 300, 140, '#ff8db1', 'Ask Mira for the fabric. Try the violet one on wood.'),
    card('rose', 670, 150, 120, 230, '#ff8db1'),
  ]);

  protected add(text?: string): void {
    const at = this.nodes().length * 24;
    const node = card(crypto.randomUUID(), 180 + at, 60 + at, 220, 140, '#ffb84d', text);
    this.nodes.update((nodes) => [...nodes.map((each) => ({ ...each, selected: false })), { ...node, selected: true }]);
    void this.flow.fitView({ duration: 300, maxZoom: 1.1 });
  }
}
