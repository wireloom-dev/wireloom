import { Injectable } from '@angular/core';
import { LocalAwareness, type CollabAwareness } from '@wireloom/collab';
import { Doc } from 'yjs';

/** The document of a diagram and its way to the others. */
@Injectable({ providedIn: 'root' })
export class DiagramConnection {
  private readonly doc = new Doc();

  // Make your Yjs provider here, with `this.doc`, and take its `awareness`. This one has nobody else.
  readonly awareness: CollabAwareness = new LocalAwareness(this.doc.clientID);

  /** Resolves when the provider has the document, for most of them with the event `sync` or `synced`. */
  load(): Promise<Doc> {
    return Promise.resolve(this.doc);
  }
}
