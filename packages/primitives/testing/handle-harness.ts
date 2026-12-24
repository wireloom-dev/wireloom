import type { HandleType, Position, XYPosition } from '@wireloom/kernel';
import type { HandleDescriptor } from '@wireloom/primitives';
import { found, notMeasured, toContainer } from './acting';
import type { FlowHarness } from './flow-harness';
import type { SampleDriver } from './sample-driver';

/**
 * A handle in a test. Get one from `NodeHarness.handle()`.
 *
 * @example
 * ```ts
 * await flow.node('a').handle('source').connectTo(flow.node('b').handle('target', 'left'));
 * ```
 */
export class HandleHarness {
  /** @param flow - the flow it is in */
  constructor(
    private readonly flow: FlowHarness,
    /** The node the handle belongs to. */
    readonly nodeId: string,
    /** Whether edges start or end here. */
    readonly type: HandleType,
    /** The id, `null` for a handle without one. */
    readonly id: string | null,
  ) {}

  /** The element. */
  get element(): Element {
    return this.descriptor.element;
  }

  /** The side of the node the handle is on. */
  side(): Position {
    return this.descriptor.position();
  }

  /** Where the centre of the handle is, in flow coordinates. */
  position(): XYPosition {
    const { nodes } = this.flow.runtime;
    const node = nodes.internalNode(this.nodeId)?.internals.positionAbsolute;
    const bounds = nodes.handles(this.nodeId)?.[this.type]?.find(({ id }) => (id ?? null) === this.id);
    if (!node || !bounds) throw notMeasured(this.name);
    return { x: node.x + bounds.x + bounds.width / 2, y: node.y + bounds.y + bounds.height / 2 };
  }

  /** Whether the handle lets the user connect it. */
  isConnectable(): boolean {
    return this.descriptor.connectable();
  }

  /** The ids of the edges that end here. */
  edgeIds(): string[] {
    const { nodeId, type, id: handleId } = this;
    return this.flow.runtime.edges.connections({ nodeId, type, handleId }).map(({ edgeId }) => edgeId);
  }

  /** Clicks the handle. A click on each of two handles connects them, unless `connectOnClick` is off. */
  async click(): Promise<void> {
    await this.answered((driver) => {
      driver.click(toContainer(this.flow, this.position()), { on: this.element });
    });
  }

  /**
   * Drags from this handle to another one. When it is done the guards have answered, also asynchronous ones, and
   * the edge is there unless one of them has refused it.
   *
   * @param handle - where the connection ends
   */
  async connectTo(handle: HandleHarness): Promise<void> {
    const { flow } = this;
    const from = toContainer(flow, this.position());
    const to = toContainer(flow, handle.position());
    const aside = flow.runtime.options.get('connectionDragThreshold')() + 1;
    await this.answered((driver) => {
      driver.down(from, { on: this.element });
      // Past the threshold, also when the two handles are in one place.
      driver.move({ x: from.x + aside, y: from.y + aside }, { on: undefined });
      driver.move(to, { on: handle.element });
      driver.up();
    });
  }

  /** Acts, and waits for the guard `beforeConnect` if it was asked. */
  private async answered(action: (driver: SampleDriver) => void): Promise<void> {
    const { transactions } = this.flow.runtime;
    const ask = transactions.beforeConnect.bind(transactions);
    let answer: unknown;
    transactions.beforeConnect = (connection) => {
      const asked = ask(connection);
      answer = asked;
      return asked;
    };
    try {
      action(this.flow.driver);
    } finally {
      // Back to the method of the class.
      Reflect.deleteProperty(transactions, 'beforeConnect');
    }
    // What a guard throws is for the error handler of the application, which the flow has told.
    await Promise.allSettled([answer]);
    await this.flow.settle();
  }

  private get name(): string {
    return `${this.type} handle ${this.id === null ? 'without an id' : `"${this.id}"`} of node "${this.nodeId}"`;
  }

  private get descriptor(): HandleDescriptor {
    const { nodeId, type, id: handleId } = this;
    const { handles } = this.flow.runtime;
    const known = handles.handlesOf(nodeId).map((handle) => `${handle.type} ${JSON.stringify(handle.id)}`);
    return found(handles.handle({ nodeId, type, handleId }), this.name, known);
  }
}
