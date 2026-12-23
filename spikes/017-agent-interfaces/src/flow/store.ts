// A stand-in for the runtime of the primitives: entity maps, one write path, undo.
import { signal } from '@angular/core';
import { Refusal } from '../tools/contract';

export interface XY {
  x: number;
  y: number;
}
export interface FlowNode {
  id: string;
  type?: string;
  position: XY;
  data: Record<string, unknown>;
  draggable?: boolean;
  deletable?: boolean;
  connectable?: boolean;
}
export interface FlowEdge {
  id: string;
  source: string;
  target: string;
  label?: string;
  deletable?: boolean;
}
export interface FlowDoc {
  nodes: readonly FlowNode[];
  edges: readonly FlowEdge[];
  viewport: { x: number; y: number; zoom: number };
}

/** The draft a command writes to. Entities are replaced, never mutated. */
export interface FlowTx {
  readonly nodes: Map<string, FlowNode>;
  readonly edges: Map<string, FlowEdge>;
  readonly viewport: FlowDoc['viewport'];
}

export interface Transaction {
  readonly origin: 'user' | 'api' | 'agent';
  readonly label: string;
  readonly before: FlowDoc;
  readonly after: FlowDoc;
}

export type Guard = (next: FlowDoc, meta: Pick<Transaction, 'origin' | 'label'>) => true | string;

export class FlowRuntime {
  private readonly state = signal<FlowDoc>({ nodes: [], edges: [], viewport: { x: 0, y: 0, zoom: 1 } });
  private readonly end = new AbortController();
  private counter = 0;
  readonly document = this.state.asReadonly();
  readonly log: Transaction[] = [];
  readonly guards: Guard[] = [];
  readonly destroyed: AbortSignal = this.end.signal;

  constructor(initial?: Partial<FlowDoc>) {
    if (initial) this.load(initial);
  }

  load(doc: Partial<FlowDoc>): void {
    this.state.update((current) => ({ ...current, ...doc }));
  }

  destroy(): void {
    this.end.abort();
  }

  newId(prefix: string, taken: ReadonlyMap<string, unknown>): string {
    let id: string;
    do id = `${prefix}${++this.counter}`;
    while (taken.has(id));
    return id;
  }

  peek(): FlowTx {
    const { nodes, edges, viewport } = this.state();
    return { nodes: new Map(nodes.map((n) => [n.id, n])), edges: new Map(edges.map((e) => [e.id, e])), viewport };
  }

  /** All or nothing: a throw or a guard veto leaves the document as it was. Reading only commits nothing. */
  transaction<R>(meta: Pick<Transaction, 'origin' | 'label'>, recipe: (tx: FlowTx) => R): R {
    const before = this.state();
    const tx = this.peek();
    const result = recipe(tx);
    const nodes = [...tx.nodes.values()];
    const edges = [...tx.edges.values()];
    if (same(before.nodes, nodes) && same(before.edges, edges)) return result;
    const after = { ...before, nodes, edges };
    for (const guard of this.guards) {
      const verdict = guard(after, meta);
      if (verdict !== true) throw new Refusal(verdict);
    }
    this.log.push({ ...meta, before, after });
    this.state.set(after);
    return result;
  }

  undo(): void {
    const last = this.log.pop();
    if (last) this.state.set(last.before);
  }
}

const same = <T>(a: readonly T[], b: readonly T[]) => a.length === b.length && a.every((item, i) => item === b[i]);
