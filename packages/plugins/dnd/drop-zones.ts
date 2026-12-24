import { Injectable, signal } from '@angular/core';
import type { XYPosition } from '@wireloom/primitives';
import type { WlDropZone } from './wl-drop-zone';

/** The drop zones of the page, so that a palette outside of every flow finds them. */
@Injectable({ providedIn: 'root' })
export class DropZones {
  /** In the order they were made. */
  readonly all = signal<readonly WlDropZone[]>([]);

  add(zone: WlDropZone): () => void {
    this.all.update((zones) => [...zones, zone]);
    return () => {
      this.all.update((zones) => zones.filter((other) => other !== zone));
    };
  }

  /**
   * The zone that is seen at a point of the browser window: the innermost one, and none where something else lies
   * above it. Only for the browser.
   */
  at({ x, y }: XYPosition): WlDropZone | undefined {
    let found: WlDropZone | undefined;
    for (const zone of this.all()) {
      const { element } = zone;
      // The root of the element, so that a flow inside a shadow root is found too.
      const hit = (element.getRootNode() as Document | ShadowRoot).elementFromPoint(x, y);
      if (hit && element.contains(hit) && (!found || found.element.contains(element))) found = zone;
    }
    return found;
  }
}
