import { DestroyRef, ErrorHandler, inject, untracked } from '@angular/core';
import { addEdge, getEdgeId, reconnectEdge, type Connection, type Edge } from '@wireloom/kernel';
import { EdgesState, FlowDiagnostics, FlowEvents, FlowOptions, FlowTransactions } from '../contracts';
import { ID_FACTORY } from '../tokens';
import type { MaybePromise } from '../types';
import { whenReady } from '../utils/maybe-promise';

/** What happens to a connection the user has made: the guards are asked, the edge is written, the application hears of it. */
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
    this.ask(
      () => this.transactions.beforeConnect(connection),
      (made) => {
        this.accept(made);
      },
    );
  }

  /**
   * Moves an edge, as {@link MadeConnections.add} adds one.
   *
   * @param edgeId - the edge
   * @param connection - what it connects from now on
   */
  reconnect(edgeId: string, connection: Connection): void {
    // The object of the application: the default options must not be written into it.
    const oldEdge = untracked(() => this.edges.list()).find(({ id }) => id === edgeId);
    if (!oldEdge) return;
    const getId = (): string => {
      const id = this.idOf(connection);
      // Another edge connects the two handles already. Upstream would have two edges with one id.
      return id !== edgeId && this.edges.edge(id) ? edgeId : id;
    };
    const [proposed = oldEdge] = untracked(() => reconnectEdge(oldEdge, connection, [oldEdge], { getEdgeId: getId }));
    this.ask(
      () => this.transactions.beforeReconnect(proposed, oldEdge),
      (made) => {
        // It can have gone while a guard took its time.
        if (!this.edges.edge(edgeId)) return;
        if (this.writes()) {
          this.transactions.transact(
            () => {
              this.edges.setEdges((edges) => [...edges.filter(({ id }) => id !== edgeId), made]);
            },
            { origin: 'user', label: 'reconnect' },
          );
        }
        // An edge a guard has made is told in full, as for a new connection.
        const newConnection = made === proposed ? connection : { sourceHandle: null, targetHandle: null, ...made };
        this.events.emit('reconnect', { oldEdge, newConnection });
      },
    );
  }

  /** Forgets the connections whose guards have not answered, because the flow ends. */
  reset(): void {
    this.flow += 1;
  }

  /** Goes on with what the guards leave, unless they refuse or the flow has ended. */
  private ask<Made>(guards: () => MaybePromise<Made | null>, accept: (made: Made) => void): void {
    const { flow } = this;
    const failed = (error: unknown): void => {
      this.errors.handleError(error);
    };
    try {
      const done = whenReady(untracked(guards), (made) => {
        if (made && flow === this.flow && !this.destroyRef.destroyed) {
          untracked(() => {
            accept(made);
          });
        }
      });
      if (done instanceof Promise) done.catch(failed);
    } catch (error) {
      failed(error);
    }
  }

  private accept(made: Edge | Connection): void {
    if (this.writes()) {
      this.transactions.transact(
        () => {
          const before = this.edges.list();
          const [edge] = addEdge(made, [...before], {
            getEdgeId: (connection) => this.idOf(connection),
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
  }

  private idOf(connection: Edge | Connection): string {
    return this.idFactory?.('edge', connection) ?? getEdgeId(connection);
  }

  /** Whether the flow may write the edges. It cannot write to a template that declares them. */
  private writes(): boolean {
    return !this.controlled() && this.edges.arrayConnected();
  }
}
