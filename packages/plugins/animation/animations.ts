import { Injectable, Injector, inject } from '@angular/core';
import type { MarkerTicker } from './marker-ticker';
import type { NodeAnimator } from './node-animation';
import { Shared } from './shared';

/** The node animation of each flow, so that every caller of one flow moves its nodes in one transaction. */
@Injectable({ providedIn: 'root' })
export class NodeAnimators extends Shared<NodeAnimator> {}

/** The markers of each flow, so that a flow asks for one frame, however many edges it has. */
@Injectable({ providedIn: 'root' })
export class MarkerTickers extends Shared<MarkerTicker> {
  /** Of the application, so that a ticker does not end with the edge that happened to make it. */
  readonly injector = inject(Injector);
}
