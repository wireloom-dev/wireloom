import type { HandleType, Node, Rect, XYPosition } from '@wireloom/kernel';
import { act, deleteElements, found, notMeasured, rendered, toContainer } from './acting';
import type { FlowHarness } from './flow-harness';
import { HandleHarness } from './handle-harness';

/**
 * A node in a test. Get one from `FlowHarness.node()`.
 *
 * It asks the flow each time, so it stays good while the node changes.
 *
 * @example
 * ```ts
 * const node = flow.node('a');
 * await node.drag({ x: 100, y: 0 });
 * expect(node.position()).toEqual({ x: 100, y: 0 });
 * ```
 */
export class NodeHarness {
  /** @param flow - the flow it is in */
  constructor(
    private readonly flow: FlowHarness,
    /** The id. */
    readonly id: string,
  ) {}

  /** The element. An error when the node is not rendered. */
  get element(): HTMLElement {
    return rendered(this.flow, 'node', this.id) as HTMLElement;
  }

  /** The node as the application has it. */
  data(): Node {
    const { nodes } = this.flow.runtime;
    return found(nodes.node(this.id), `node "${this.id}"`, nodes.ids());
  }

  /** Whether the node is in the flow. */
  exists(): boolean {
    return this.flow.runtime.nodes.node(this.id) !== undefined;
  }

  /** The position in flow coordinates, or relative to the parent. */
  position(): XYPosition {
    return this.data().position;
  }

  /** The area the node covers, in flow coordinates. */
  bounds(): Rect {
    this.data();
    const { nodes } = this.flow.runtime;
    const size = nodes.measured(this.id);
    if (!size) throw notMeasured(`Node "${this.id}"`);
    return nodes.getNodesBounds([this.id]);
  }

  /** Whether the node is selected. */
  isSelected(): boolean {
    return this.data().selected ?? false;
  }

  /** The handles, in the order they were added. */
  handles(): HandleHarness[] {
    const handles = this.flow.runtime.handles.handlesOf(this.id);
    return handles.map(({ type, id }) => new HandleHarness(this.flow, this.id, type, id));
  }

  /**
   * One handle.
   *
   * @param type - whether edges start or end there
   * @param id - its id. Without one the handle without an id is meant, or the only one of the type
   */
  handle(type: HandleType, id: string | null = null): HandleHarness {
    const handles = this.handles().filter((handle) => handle.type === type);
    const [only] = handles.length === 1 && id === null ? handles : [];
    return found(
      handles.find((handle) => handle.id === id) ?? only,
      `${type} handle ${id === null ? 'without an id' : `"${id}"`} on node "${this.id}"`,
      this.handles().map((handle) => `${handle.type} ${JSON.stringify(handle.id)}`),
    );
  }

  /**
   * Clicks the node.
   *
   * @param button - 0 for the left mouse button, 2 for the right one, which asks for the context menu
   */
  async click(button = 0): Promise<void> {
    await act(this.flow, (driver) => {
      driver.click(this.centre(), { on: this.element, button });
    });
  }

  /** Double clicks the node. */
  async doubleClick(): Promise<void> {
    await act(this.flow, (driver) => {
      driver.doubleClick(this.centre(), { on: this.element });
    });
  }

  /** Moves the pointer over the node. */
  async hover(): Promise<void> {
    await act(this.flow, (driver) => {
      driver.move(this.centre(), { on: this.element });
    });
  }

  /**
   * Drags the node with the mouse, by its drag handle if it has one. The grid and the extents of the flow hold.
   * A node that cannot be dragged stays where it is.
   *
   * @param delta - how far, in flow coordinates
   */
  async drag(delta: XYPosition): Promise<void> {
    const { viewport, options } = this.flow.runtime;
    const { zoom } = viewport.viewport();
    const from = this.centre();
    const threshold = options.get('nodeDragThreshold')();
    // The node follows from where the pointer has passed the threshold, so that part of the way is extra.
    const start = { x: from.x + (threshold > 0 ? threshold + 1 : 0), y: from.y };
    await act(this.flow, (driver) => {
      driver.down(from, { on: this.dragElement() });
      driver.move(start);
      for (const share of [0.5, 1]) {
        driver.move({ x: start.x + delta.x * zoom * share, y: start.y + delta.y * zoom * share });
      }
      driver.up();
    });
  }

  /**
   * Drags the node to a position, as `drag()` does.
   *
   * @param position - in flow coordinates, or relative to the parent
   */
  async dragTo(position: XYPosition): Promise<void> {
    const { x, y } = this.position();
    await this.drag({ x: position.x - x, y: position.y - y });
  }

  /**
   * Selects the node alone and runs the command `selection.delete`, as the delete key does. What must not be
   * deleted, or what a guard keeps, is still there afterwards.
   */
  async delete(): Promise<void> {
    this.data();
    await deleteElements(this.flow, { nodes: [this.id] });
  }

  /** The middle of the node in pixels of the container. */
  private centre(): XYPosition {
    const { x, y, width, height } = this.bounds();
    return toContainer(this.flow, { x: x + width / 2, y: y + height / 2 });
  }

  /** What a user has to press to drag the node. */
  private dragElement(): Element {
    const { element } = this;
    const { dragHandle } = this.data();
    const { elements } = this.flow.runtime;
    const inside = [...element.querySelectorAll('*')];
    const isHandle = (candidate: Element): boolean => {
      const { part } = elements.resolve([candidate], element);
      return part.kind === 'drag-handle' && part.id === this.id;
    };
    return inside.find(isHandle) ?? (dragHandle ? element.querySelector(dragHandle) : null) ?? element;
  }
}
