import { DestroyRef, ErrorHandler, inject, untracked } from '@angular/core';
import { addEdge, getEdgeId, type Connection, type Edge } from '@wireloom/kernel';
import { EdgesState, FlowDiagnostics, FlowEvents, FlowOptions, FlowTransactions } from '../contracts';
import { ID_FACTORY } from '../tokens';
import { whenReady } from '../utils/maybe-promise';

/** What happens to a connection the user has made: the guards are asked, the edge is added, the application hears of it. */
export class MadeConnections {
  private readonly transactions = inject(FlowTransactions);
  private readonly edges = inject(EdgesState);
  private readonly events = inject(FlowEvents);
  private readonly diagnostics = inject(FlowDiagnostics);
  private readonly errors = inject(ErrorHandler);
  private readonly destroyRef = inject(DestroyRef);
  private readonly controlled = inject(FlowOptions).get('controlled');
  private readonly idFactory = inject(ID_FACTORY, { optional: true });
  /** Counts the flows that had these services. An answer for one that has ended comes too late. */
  private flow = 0;

  /**
   * Adds the edge of a connection, at once unless a guard is asynchronous. A guard that fails refuses.
   *
   * @param connection - what the user has connected
   */
  add(connection: Connection): void {
    const { flow } = this;
    const failed = (error: unknown): void => {
      this.errors.handleError(error);
    };
    try {
      const done = whenReady(
        untracked(() => this.transactions.beforeConnect(connection)),
        (made) => {
          if (made && flow === this.flow && !this.destroyRef.destroyed) this.accept(made);
        },
      );
      if (done instanceof Promise) done.catch(failed);
    } catch (error) {
      failed(error);
    }
  }

  /** Forgets the connections whose guards have not answered, because the flow ends. */
  reset(): void {
    this.flow += 1;
  }

  private accept(made: Edge | Connection): void {
    untracked(() => {
      if (this.adds()) {
        this.transactions.transact(
          () => {
            const before = this.edges.list();
            const [edge] = addEdge(made, [...before], {
              getEdgeId: (connection) => this.idFactory?.('edge', connection) ?? getEdgeId(connection),
              onError: (code, message) => {
                this.diagnostics.report(code, message);
              },
            }).slice(before.length);
            // There is none when the two handles are connected already, as upstream.
            if (edge) this.edges.addEdges(edge);
          },
          { origin: 'user', label: 'connect' },
        );
      }
      // An edge a guard has made is told in full: where the flow adds nothing, the application adds it.
      this.events.emit('connect', { sourceHandle: null, targetHandle: null, ...made });
    });
  }

  /** Whether the flow may write the edges. It cannot write to a template that declares them. */
  private adds(): boolean {
    return !this.controlled() && this.edges.arrayConnected();
  }
}
