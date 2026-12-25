import { ErrorHandler, Injector, afterNextRender, effect, inject, untracked, type Signal } from '@angular/core';
import { EdgesState, FlowDiagnostics, FlowWriter, NodesState } from '../contracts';
import type { Unregister } from '../types';
import { onServer } from '../utils/is-browser';
import { keepFollowed } from '../utils/is-followed';

declare const ngDevMode: unknown;

type Kind = 'node' | 'edge' | 'handle';
type Write = () => void;

/**
 * One effect for all elements. The state says what has changed, so the pass costs that and not the size of the flow.
 */
export class DefaultFlowWriter extends FlowWriter {
  private readonly nodes = inject(NodesState);
  private readonly edges = inject(EdgesState);
  private readonly errors = inject(ErrorHandler);
  private readonly injector = inject(Injector);

  /** By id, because an id can be on several elements: for a moment while a list is replaced, or for good. */
  private readonly writes: Readonly<Record<Kind, Map<string, readonly Write[]>>> = {
    node: new Map(),
    edge: new Map(),
    handle: new Map(),
  };
  private started = false;

  /** Development only: tells the developer tools how much a pass has written. */
  declare told?: (topic: string, nodes: number, edges: number) => void;

  constructor() {
    super();
    if (ngDevMode) {
      const diagnostics = inject(FlowDiagnostics);
      this.told = (...what) => {
        diagnostics.log(...what);
      };
    }
    // No render hook runs there.
    onServer(() => {
      this.afterTemplates = (write) => {
        write();
      };
    });
  }

  override write(kind: Kind, id: string, write: Write): Unregister {
    if (!this.started) this.start();
    const writes = this.writes[kind];
    // Not a spread, which makes room for more: most ids have one.
    writes.set(id, writes.get(id)?.concat(write) ?? [write]);
    this.run(write);
    return () => {
      const left = (writes.get(id) ?? []).filter((other) => other !== write);
      if (left.length > 0) writes.set(id, left);
      else writes.delete(id);
    };
  }

  override follow(kind: Kind, source: Signal<unknown>): Unregister {
    let seen = untracked(source);
    const end = keepFollowed(source);
    const following = effect(
      () => {
        const value = source();
        end();
        if (value === seen) return;
        seen = value;
        untracked(() => {
          this.again(kind, [...this.writes[kind].keys()]);
        });
      },
      { injector: this.injector },
    );
    return () => {
      end();
      following.destroy();
    };
  }

  /**
   * With the first element. Before that a flow that shows none has nothing to do, and its inputs may not be set.
   * What there is to write until now, the elements write when they come.
   */
  private start(): void {
    this.started = true;
    untracked(() => this.edges.takeWrites(this.nodes.takeWrites()));
    const read = (): void => {
      this.nodes.writeEpoch();
      this.edges.writeEpoch();
    };
    const end = keepFollowed(read);
    effect(
      () => {
        read();
        end();
        untracked(() => {
          const nodes = this.nodes.takeWrites();
          this.again('node', nodes.keys());
          const edges = this.edges.takeWrites(nodes);
          this.again('edge', edges);
          if (ngDevMode) this.told?.('written', nodes.size, Array.from(edges).length);
        });
      },
      { injector: this.injector },
    );
  }

  private again(kind: Kind, ids: Iterable<string>): void {
    const later: string[] = [];
    for (const id of ids) {
      if (!this.writes[kind].has(id)) continue;
      const element = kind === 'edge' ? this.edges.edge(id) : this.nodes.node(id);
      if (element && !element.hidden) this.writeAll(kind, id);
      else later.push(id);
    }
    if (later.length === 0) return;
    // One hook for all of them: another document replaces every node.
    this.afterTemplates(() => {
      for (const id of later) this.writeAll(kind, id);
    });
  }

  private writeAll(kind: Kind, id: string): void {
    for (const write of this.writes[kind].get(id) ?? []) this.run(write);
  }

  /** Later, because the element of what has gone, or is hidden, has mostly gone by then as well. */
  private afterTemplates(write: Write): void {
    afterNextRender({ write }, { injector: this.injector });
  }

  private run(write: Write): void {
    try {
      untracked(write);
    } catch (error) {
      this.errors.handleError(error);
    }
  }
}
