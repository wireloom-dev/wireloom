import { Component, ViewEncapsulation, input, model } from '@angular/core';
import { CollabPresence, WlCollab, injectCollab, type LocalAwareness } from '@wireloom/collab';
import { Panel, Wireloom, injectFlow, type Edge, type Node } from '@wireloom/core';
import { Background } from '@wireloom/core/background';
import { WlHistory, injectHistory } from '@wireloom/plugins/history';
import type { Doc } from 'yjs';

/** Undo and redo, a button for a new node, and who else is there. */
@Component({
  selector: 'app-shared-tools',
  template: `
    <button type="button" [disabled]="!history.canUndo()" (click)="history.undo()">Undo</button>
    <button type="button" [disabled]="!history.canRedo()" (click)="history.redo()">Redo</button>
    <button type="button" (click)="add()">Add a node</button>
    @for (person of collab.participants(); track person.clientId) {
      <button type="button" [disabled]="!person.cursor" (click)="goTo(person.cursor)">Go to {{ person.name }}</button>
    }
    <span>{{ collab.participants().length > 0 ? '' : 'Nobody else is here' }}</span>
  `,
  encapsulation: ViewEncapsulation.None,
})
export class SharedTools {
  private readonly flow = injectFlow();
  protected readonly history = injectHistory();
  protected readonly collab = injectCollab();

  protected add(): void {
    const count = this.flow.getNodes().length;
    this.flow.addNodes({
      // Nobody else may have the same id.
      id: crypto.randomUUID(),
      position: { x: 40 + (count % 4) * 30, y: 240 + count * 20 },
      data: { label: `Step ${String(count + 1)}` },
    });
  }

  protected goTo(cursor: { readonly x: number; readonly y: number } | null): void {
    if (cursor) void this.flow.setCenter(cursor.x, cursor.y, { zoom: this.flow.getZoom(), duration: 300 });
  }
}

/** What one person has in front of them. */
@Component({
  selector: 'app-shared-flow',
  imports: [Background, CollabPresence, Panel, SharedTools, WlCollab, WlHistory, Wireloom],
  template: `
    <wire-loom
      wlHistory
      keyScope="element"
      [id]="name()"
      [wlCollab]="doc()"
      [collabAwareness]="awareness()"
      [collabUser]="{ name: name(), color: color() }"
      [(nodes)]="nodes"
      [(edges)]="edges"
    >
      <wl-background [id]="name()" />
      <wl-collab-presence />
      <wl-panel position="top-left">
        <strong>{{ name() }}</strong>
        <app-shared-tools />
      </wl-panel>
    </wire-loom>
  `,
  encapsulation: ViewEncapsulation.None,
})
export class SharedFlow {
  readonly name = input.required<string>();
  readonly color = input.required<string>();
  readonly doc = input.required<Doc>();
  readonly awareness = input.required<LocalAwareness>();
  readonly nodes = model.required<Node[]>();
  readonly edges = model.required<Edge[]>();
}
