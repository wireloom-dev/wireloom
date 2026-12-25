import { Component, ViewEncapsulation, computed, inject } from '@angular/core';
import { Wireloom, type Connection, type Edge } from '@wireloom/core';
import { Background } from '@wireloom/core/background';
import { Controls } from '@wireloom/core/controls';
import { Mixer } from './mixer';
import { DyeNode, ScreenNode, SwirlNode, WavesNode } from './mixer-nodes';

const wire = (source: string, target: string, targetHandle: string): Edge => ({
  id: `${source}-${target}-${targetHandle}`,
  source,
  target,
  targetHandle,
});

/** Dyes, waves and swirls on wires: every node shows what comes out of it, and it moves while you change it. */
@Component({
  selector: 'app-light-mixer',
  imports: [Background, Controls, Wireloom],
  providers: [Mixer],
  template: `
    <div class="show light-mixer">
      <wire-loom
        fitView
        [fitViewOptions]="{ maxZoom: 1.1, padding: 0.06 }"
        [minZoom]="0.2"
        edgesReconnectable
        [(nodes)]="mixer.nodes"
        [edges]="wires()"
        (edgesChange)="mixer.edges.set($event)"
        [nodeTypes]="nodeTypes"
        [isValidConnection]="free"
      >
        <wl-background />
        <wl-controls [showInteractive]="false" />
      </wire-loom>
    </div>
  `,
  styleUrls: ['../showcase.css', './light-mixer.css'],
  encapsulation: ViewEncapsulation.None,
})
export default class LightMixer {
  protected readonly mixer = inject(Mixer);
  protected readonly nodeTypes = { dye: DyeNode, waves: WavesNode, swirl: SwirlNode, screen: ScreenNode };

  /** A wire from a dye has its color. */
  protected readonly wires = computed(() => {
    const colors = new Map(
      this.mixer.nodes().flatMap((node) => (node.type === 'dye' ? [[node.id, node.data.color]] : [])),
    );
    return this.mixer.edges().map((edge) => {
      const stroke = colors.get(edge.source);
      return stroke === undefined ? edge : { ...edge, style: { stroke } };
    });
  });

  constructor() {
    this.mixer.nodes.set([
      { id: 'rose', type: 'dye', position: { x: 0, y: 0 }, data: { color: '#ff4f8b' } },
      { id: 'amber', type: 'dye', position: { x: 0, y: 110 }, data: { color: '#ffb13d' } },
      { id: 'sea', type: 'dye', position: { x: 0, y: 290 }, data: { color: '#18c5c9' } },
      { id: 'first', type: 'waves', position: { x: 220, y: 0 }, data: { count: 1.4, soft: 0.8 } },
      { id: 'swirl', type: 'swirl', position: { x: 480, y: 0 }, data: { turn: 1.1 } },
      { id: 'second', type: 'waves', position: { x: 480, y: 225 }, data: { count: 0.9, soft: 0.9 } },
      { id: 'screen', type: 'screen', position: { x: 750, y: 60 }, data: {} },
    ]);
    this.mixer.edges.set([
      wire('rose', 'first', 'a'),
      wire('amber', 'first', 'b'),
      wire('first', 'swirl', 'a'),
      wire('swirl', 'second', 'a'),
      wire('sea', 'second', 'b'),
      wire('second', 'screen', 'a'),
    ]);
  }

  /** One wire to an input. Pull the old one off to put another there. */
  protected readonly free = (link: Connection | Edge): boolean =>
    link.source !== link.target &&
    !this.mixer
      .edges()
      .some(
        (edge) =>
          edge.target === link.target &&
          edge.targetHandle === link.targetHandle &&
          !('id' in link && link.id === edge.id),
      );
}
