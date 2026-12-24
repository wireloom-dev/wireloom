import type { Node, NodeChange, TransactionChanges, XYPosition } from '@wireloom/kernel';
import type { FlowRuntime, LiveTransaction, Unregister } from '@wireloom/primitives';

/** Where a node goes, in the terms of its data. */
export interface Destination {
  readonly position: XYPosition;
  /** For a parent, whose size follows its children. */
  readonly size?: { readonly width: number; readonly height: number };
  /** Fields that change with the first step. */
  readonly fields?: Partial<Node>;
}

interface Leg {
  readonly from: Destination;
  readonly to: Destination;
}

/** Slow at both ends. */
const ease = (t: number): number => (t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2);
const between = (from: number, to: number, share: number): number => (share === 1 ? to : from + (to - from) * share);

/** Whether a write by somebody else takes the place of a node, or the node itself, out of our hands. */
const takesOver = (change: NodeChange): boolean =>
  change.type !== 'select' && change.type !== 'data' && !(change.type === 'dimensions' && !change.setAttributes);

/**
 * Nodes on the way to their new places: one live transaction, however many frames it takes and however often the
 * destination changes on the way.
 */
export class Journey {
  private readonly legs = new Map<string, Leg>();
  private live: LiveTransaction | undefined;
  private stopGuard: Unregister | undefined;
  private stopFrame: Unregister | undefined;
  private settle: ((arrived: boolean) => void) | undefined;
  /** Whether the fields of the destinations are still to be written. */
  private hasFields = false;

  constructor(private readonly runtime: FlowRuntime) {}

  /** Where a node will be when it arrives, or `undefined` when it is not on the way. */
  destination(id: string): XYPosition | undefined {
    return this.legs.get(id)?.to.position;
  }

  /**
   * Sends nodes to their places. The ones that are still on the way go on from where they are.
   *
   * @returns whether they arrived, and were not sent somewhere else or back
   */
  go(destinations: ReadonlyMap<string, Destination>, duration: number): Promise<boolean> {
    this.settle?.(false);
    this.stopFrame?.();
    const { clock, nodes, transactions } = this.runtime;
    const all = new Map([...this.legs].map(([id, { to }]) => [id, to]));
    for (const [id, to] of destinations) all.set(id, to);
    this.legs.clear();
    this.hasFields = true;
    for (const [id, to] of all) {
      const node = nodes.node(id);
      if (!node) continue;
      const from: Destination = {
        position: node.position,
        ...(to.size && { size: { width: 0, height: 0, ...nodes.measured(id) } }),
      };
      const stays =
        from.position.x === to.position.x &&
        from.position.y === to.position.y &&
        from.size?.width === to.size?.width &&
        from.size?.height === to.size?.height;
      if (!stays || to.fields) this.legs.set(id, { from, to });
    }

    return new Promise((resolve) => {
      this.settle = resolve;
      if (this.legs.size === 0) {
        this.end(true);
        return;
      }
      if (!this.live) {
        this.live = transactions.begin({ origin: 'api', label: 'layout' });
        this.stopGuard = transactions.intercept((changes, next, meta) => {
          if (meta !== this.live?.meta && this.isTakenOver(changes)) {
            // Undo during the journey takes the journey back. Anybody else finds the nodes where they belong.
            if (meta.origin === 'history') this.cancel();
            else this.arrive();
          }
          next(changes);
        });
      }
      const start = clock.now();
      const step = (time: number): void => {
        const share = (time - start) / duration;
        if (share >= 1) this.arrive();
        else {
          this.move(ease(share));
          this.stopFrame = clock.frame(step);
        }
      };
      if (duration > 0) this.stopFrame = clock.frame(step);
      else this.arrive();
    });
  }

  /** Puts every node in its place now. */
  arrive(): void {
    if (this.legs.size === 0) return;
    this.move(1);
    this.end(true);
  }

  /** Puts every node back where it came from. */
  cancel(): void {
    if (this.live) this.end(false);
  }

  /** Ends the journey with its owner. */
  destroy(): void {
    try {
      this.arrive();
    } catch {
      // The flow has gone first and takes no more writes, so the nodes stay at the last step.
      this.settleAs(false);
    }
  }

  private move(share: number): void {
    const nodeChanges: NodeChange[] = [];
    for (const [id, { from, to }] of this.legs) {
      if (this.hasFields && to.fields) nodeChanges.push({ id, type: 'update', item: to.fields });
      if (from.size && to.size) {
        const dimensions = {
          width: between(from.size.width, to.size.width, share),
          height: between(from.size.height, to.size.height, share),
        };
        nodeChanges.push({ id, type: 'dimensions', dimensions, setAttributes: true });
      }
      const position = {
        x: between(from.position.x, to.position.x, share),
        y: between(from.position.y, to.position.y, share),
      };
      nodeChanges.push({ id, type: 'position', position });
    }
    this.hasFields = false;
    this.live?.update({ nodeChanges });
  }

  private end(arrived: boolean): void {
    const { live } = this;
    this.live = undefined;
    if (arrived) live?.commit();
    else live?.rollback();
    this.settleAs(arrived);
  }

  private settleAs(arrived: boolean): void {
    const { settle } = this;
    this.stopFrame?.();
    this.stopGuard?.();
    this.legs.clear();
    this.stopGuard = undefined;
    this.settle = undefined;
    settle?.(arrived);
  }

  private isTakenOver({ nodeChanges, nodeOrder }: TransactionChanges): boolean {
    return nodeOrder !== undefined || nodeChanges.some((change) => this.legs.has(change.id) && takesOver(change));
  }
}
