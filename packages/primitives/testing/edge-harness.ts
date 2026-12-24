import type { Edge, EdgeEndpoints } from '@wireloom/kernel';
import { act, deleteElements, found, notMeasured, rendered, toContainer } from './acting';
import type { FlowHarness } from './flow-harness';

/**
 * An edge in a test. Get one from `FlowHarness.edge()`.
 *
 * It asks the flow each time, so it stays good while the edge changes.
 *
 * @example
 * ```ts
 * await flow.edge('a-b').click();
 * expect(flow.edge('a-b').isSelected()).toBe(true);
 * ```
 */
export class EdgeHarness {
  /** @param flow - the flow it is in */
  constructor(
    private readonly flow: FlowHarness,
    /** The id. */
    readonly id: string,
  ) {}

  /** The element. An error when the edge is not rendered. */
  get element(): Element {
    return rendered(this.flow, 'edge', this.id);
  }

  /** The edge, with the fields of `defaultEdgeOptions` filled in. */
  data(): Edge {
    const { edges } = this.flow.runtime;
    return found(edges.edge(this.id), `edge "${this.id}"`, edges.ids());
  }

  /** Whether the edge is in the flow. */
  exists(): boolean {
    return this.flow.runtime.edges.edge(this.id) !== undefined;
  }

  /** Where the edge starts and ends, in flow coordinates. */
  endpoints(): EdgeEndpoints {
    this.data();
    const endpoints = this.flow.runtime.edges.endpoints(this.id);
    if (!endpoints) throw notMeasured(`Edge "${this.id}"`);
    return endpoints;
  }

  /** Whether the edge is selected. */
  isSelected(): boolean {
    return this.data().selected ?? false;
  }

  /**
   * Clicks the edge, half way between its ends.
   *
   * @param button - 0 for the left mouse button, 2 for the right one, which asks for the context menu
   */
  async click(button = 0): Promise<void> {
    const { sourceX, sourceY, targetX, targetY } = this.endpoints();
    const point = toContainer(this.flow, { x: (sourceX + targetX) / 2, y: (sourceY + targetY) / 2 });
    await act(this.flow, (driver) => {
      driver.click(point, { on: this.element, button });
    });
  }

  /**
   * Selects the edge alone and runs the command `selection.delete`, as the delete key does. An edge that must not
   * be deleted, or that a guard keeps, is still there afterwards.
   */
  async delete(): Promise<void> {
    this.data();
    await deleteElements(this.flow, { edges: [this.id] });
  }
}
