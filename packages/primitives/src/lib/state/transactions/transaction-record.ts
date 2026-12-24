import {
  coalesce,
  createTransaction,
  mergeTransactions,
  type Edge,
  type Node,
  type Transaction,
  type TransactionChanges,
  type TransactionMeta,
} from '@wireloom/kernel';
import type { EdgesState, NodesState } from '../../contracts';
import { concernsEdges, concernsNodes, fitting, inverseOf, isEmpty, type Presence } from './changes';

/** Steps are joined when there are this many, so a long drag neither fills the memory nor ends with a pause. */
const JOIN_AT = 32;

/** Which elements came and went, in a list of steps. */
class Arrivals {
  private readonly present = new Map<string, boolean>();
  /** Whether elements both came and went, in different steps. Then changes alone do not say where each one is. */
  mixed = false;

  constructor(private readonly inState: Presence) {}

  /** Whether an element is there after the steps so far. In declarative mode the state does not know it yet. */
  readonly has: Presence = (id) => this.present.get(id) ?? this.inState(id);

  note(changes: readonly { readonly id: string; readonly type: string }[]): void {
    const earlier = new Set(this.present.values());
    for (const { id, type } of changes) {
      if (type !== 'add' && type !== 'remove') continue;
      const comes = type === 'add';
      this.mixed ||= earlier.has(!comes);
      this.present.set(id, comes);
    }
  }
}

/**
 * The steps of a transaction that is not finished, and the state from before: what a live transaction
 * and `transact` need to end as one transaction, or to be taken back.
 */
export class TransactionRecord {
  /** The steps, the older ones joined. */
  steps: Transaction[] = [];
  private nodesBefore: readonly Node[] | undefined;
  private edgesBefore: readonly Edge[] | undefined;
  private readonly nodeArrivals = new Arrivals((id) => this.nodes.node(id) !== undefined);
  private readonly edgeArrivals = new Arrivals((id) => this.edges.edge(id) !== undefined);

  constructor(
    readonly meta: TransactionMeta,
    private readonly nodes: NodesState,
    private readonly edges: EdgesState,
  ) {}

  /**
   * Keeps the state as it is now, unless it has been kept before. For a controlled flow, where the
   * application applies a step while it hears of it, so before `add`.
   */
  remember(): void {
    // The lists are immutable, so keeping them costs nothing.
    this.nodesBefore ??= this.nodes.list();
    this.edgesBefore ??= this.edges.list();
  }

  /**
   * Adds a step. Call it before the state applies the step.
   *
   * @param applied - whether the application has applied the step already, so the state cannot tell what fits
   * @returns what of the step has an effect, or `undefined` when nothing has
   */
  add(changes: TransactionChanges, applied = false): Transaction | undefined {
    const step = createTransaction(
      this.meta,
      applied ? changes : fitting(changes, this.nodeArrivals.has, this.edgeArrivals.has),
    );
    if (isEmpty(step)) return undefined;
    if (concernsNodes(step)) this.nodesBefore ??= this.nodes.list();
    if (concernsEdges(step)) this.edgesBefore ??= this.edges.list();
    this.nodeArrivals.note(step.nodeChanges);
    this.edgeArrivals.note(step.edgeChanges);
    this.steps.push(step);
    if (this.steps.length >= JOIN_AT) this.join();
    return step;
  }

  /** Everything the steps did, one change per element and field. Call it while the state shows the steps. */
  changes(): TransactionChanges | undefined {
    const joined = this.join();
    return (
      joined && {
        ...joined,
        ...(this.nodeArrivals.mixed && { nodeOrder: [...this.nodes.ids()] }),
        ...(this.edgeArrivals.mixed && { edgeOrder: [...this.edges.ids()] }),
      }
    );
  }

  /** What restores the state from before. */
  inverse(): TransactionChanges {
    const changes = this.changes();
    return changes
      ? inverseOf(changes, this.nodesBefore ?? [], this.edgesBefore ?? [])
      : { nodeChanges: [], edgeChanges: [] };
  }

  private join(): Transaction | undefined {
    const [first, ...others] = this.steps;
    if (!first) return undefined;
    const joined = coalesce(mergeTransactions([first, ...others]));
    this.steps = [joined];
    return joined;
  }
}
