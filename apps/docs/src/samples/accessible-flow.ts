import { Component, signal } from '@angular/core';
import { Wireloom, provideWireloom, withMessages, type Edge, type Node } from '@wireloom/core';

@Component({
  selector: 'app-accessible-flow',
  imports: [Wireloom],
  providers: [
    // What a screen reader hears, in your language.
    provideWireloom(
      withMessages({
        'node.a11yDescription.default': 'Mit Eingabe oder Leertaste auswählen. Entf löscht, Escape bricht ab.',
        'edge.a11yDescription.default': 'Mit Eingabe oder Leertaste die Verbindung auswählen.',
        'controls.ariaLabel': 'Ansicht',
      }),
    ),
  ],
  template: `<wire-loom [(nodes)]="nodes" [(edges)]="edges" fitView />`,
})
export class AccessibleFlow {
  protected readonly nodes = signal<Node[]>([
    // `ariaLabel` is the name of the node for assistive technology.
    { id: 'a', position: { x: 0, y: 0 }, data: { label: '1' }, ariaLabel: 'Schritt 1: Entwurf' },
    { id: 'b', position: { x: 0, y: 140 }, data: { label: '2' }, ariaLabel: 'Schritt 2: Prüfung' },
  ]);
  protected readonly edges = signal<Edge[]>([
    { id: 'a-b', source: 'a', target: 'b', ariaLabel: 'Vom Entwurf zur Prüfung' },
  ]);
}
