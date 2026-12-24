import { Directive, type WritableSignal } from '@angular/core';
import { reconnectEdge, type Edge, type Node, type ReconnectEvent } from '@wireloom/core';

/**
 * What the pages the upstream suite visits have in common: upstream's `generic-tests/Flow.tsx`. The
 * data and options of each page are the ones of the upstream file with the same path.
 *
 * Every flow has the id `1`, because the suite looks for the markers of the first flow, and can
 * reconnect edges, because upstream's page passes `onReconnect`.
 *
 * The pages are sealed: a wrong one is an interface change request (plan/PROTOCOL.md).
 */
@Directive({ host: { style: 'display: block; height: 100vh' } })
export abstract class GenericPage {
  abstract readonly nodes: WritableSignal<Node[]>;
  abstract readonly edges: WritableSignal<Edge[]>;

  protected reconnect({ oldEdge, newConnection }: ReconnectEvent): void {
    this.edges.update((edges) => reconnectEdge(oldEdge, newConnection, edges));
  }
}
