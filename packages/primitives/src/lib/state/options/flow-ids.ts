import { Injectable } from '@angular/core';

/**
 * Counts the flows of one application, so every flow has an id and the server and the browser give
 * the same one. A counter of the module would go on from request to request.
 */
@Injectable({ providedIn: 'root' })
export class FlowIds {
  private count = 0;

  /** The id of a new flow. */
  next(): string {
    this.count += 1;
    return String(this.count);
  }
}
