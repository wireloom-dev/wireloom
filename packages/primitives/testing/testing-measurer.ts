import { Injector, afterNextRender, computed, effect, inject, signal, untracked } from '@angular/core';
import {
  Position,
  type Dimensions,
  type HandleBounds,
  type HandleType,
  type Node,
  type NodeChange,
  type NodeHandleBounds,
  type Rect,
  type XYPosition,
} from '@wireloom/kernel';
import {
  FlowMeasurer,
  FlowOptions,
  FlowTransactions,
  HandleRegistry,
  NodesState,
  ViewportState,
  type HandleDescriptor,
  type NodeMeasurement,
  type Unregister,
} from '@wireloom/primitives';

/**
 * A handle that `provideWireloomTesting()` has to place, for the option `handlePosition`.
 *
 * @example
 * ```ts
 * const inTheCorner = ({ id, nodeSize }: HandleToPlace) =>
 *   id === 'corner' ? { x: nodeSize.width, y: nodeSize.height } : undefined;
 * ```
 */
export interface HandleToPlace {
  /** The node of the handle. */
  readonly node: Node;
  /** The size the node has in the test. */
  readonly nodeSize: Dimensions;
  /** The id of the handle, `null` for a handle without one. */
  readonly id: string | null;
  /** Whether edges start or end here. */
  readonly type: HandleType;
  /** The side of the node the handle says it is on. */
  readonly position: Position;
}

/** What the measurer answers instead of the browser. */
export interface TestSizes {
  readonly container: Dimensions;
  readonly node: Dimensions | ((node: Node) => Dimensions);
  readonly handle: ((handle: HandleToPlace) => XYPosition | undefined) | undefined;
}

/** Width and height of a handle. Edges start at its outer side, half of it away from the node. */
const HANDLE = 6;

const isSame = (a: Partial<Dimensions> | null | undefined, b: Partial<Dimensions> | null | undefined): boolean =>
  a?.width === b?.width && a?.height === b?.height;

/** The point at a share of a side. */
function onSide(side: Position, { width, height }: Dimensions, share: number): XYPosition {
  switch (side) {
    case Position.Left:
      return { x: 0, y: height * share };
    case Position.Right:
      return { x: width, y: height * share };
    case Position.Bottom:
      return { x: width * share, y: height };
    case Position.Top:
      return { x: width * share, y: 0 };
  }
}

/**
 * Sizes from the options of a test. Nothing is read from the layout but the corner of the container, and
 * nothing waits for a frame: what is due is written right after the render that made it due, in the same tick.
 */
export class TestingMeasurer extends FlowMeasurer {
  private readonly injector = inject(Injector);
  private readonly container = signal<HTMLElement | null>(null);
  private readonly observed = new Map<string, HTMLElement>();
  private readonly due = new Set<string>();
  private hook: { destroy(): void } | null = null;

  constructor(private readonly sizes: TestSizes) {
    super();
    const options = inject(FlowOptions);
    const width = options.get('width');
    const height = options.get('height');
    effect(() => {
      const size = this.container()
        ? { width: width() ?? sizes.container.width, height: height() ?? sizes.container.height }
        : { width: width(), height: height() };
      if (size.width === undefined || size.height === undefined) return;
      const known: Dimensions = { width: size.width, height: size.height };
      untracked(() => {
        this.injector.get(ViewportState).setSize(known);
      });
    });
  }

  override observeContainer(element: HTMLElement): Unregister {
    this.container.set(element);
    return () => {
      if (untracked(this.container) === element) this.container.set(null);
    };
  }

  override observeNode(id: string, element: HTMLElement): Unregister {
    this.observed.set(id, element);
    // There is no observer of the browser that tells of a new size, so the size itself is followed.
    const size = computed(() => this.sizeOf(this.injector.get(NodesState).node(id)), { equal: isSame });
    const following = effect(
      () => {
        size();
        untracked(() => {
          this.request([id]);
        });
      },
      { injector: this.injector },
    );
    return () => {
      following.destroy();
      if (this.observed.get(id) === element) this.observed.delete(id);
    };
  }

  override request(ids: readonly string[] = [...this.observed.keys()]): void {
    for (const id of ids) this.due.add(id);
    this.hook ??= afterNextRender(
      {
        read: () => {
          this.flush();
        },
      },
      { injector: this.injector },
    );
  }

  override flush(): void {
    this.hook?.destroy();
    this.hook = null;
    untracked(() => {
      this.measure();
    });
  }

  override containerRect(): Rect | null {
    const element = untracked(this.container);
    if (!element) return null;
    const { left: x, top: y } = element.getBoundingClientRect();
    return { x, y, ...untracked(this.injector.get(ViewportState).size) };
  }

  /** The size of a node that is shown. A fixed one wins, as it does in the browser. */
  private sizeOf(node: Node | undefined): Dimensions | null {
    if (!node || node.hidden) return null;
    const { node: size } = this.sizes;
    const { width, height } = typeof size === 'function' ? size(node) : size;
    return { width: node.width ?? width, height: node.height ?? height };
  }

  private measure(): void {
    const nodes = this.injector.get(NodesState);
    const measurements = [...this.due].flatMap((id): Required<NodeMeasurement>[] => {
      const node = nodes.node(id);
      const dimensions = this.sizeOf(node);
      if (!node || !dimensions || !this.observed.has(id)) return [];
      return [{ id, dimensions, handles: this.place(node, dimensions) }];
    });
    this.due.clear();
    if (measurements.length === 0) return;
    const nodeChanges = measurements.flatMap(({ id, dimensions }): NodeChange[] =>
      isSame(nodes.node(id)?.measured, dimensions) ? [] : [{ id, type: 'dimensions', dimensions }],
    );
    // In the order of the real one: the flow knows the sizes when the application hears of them.
    nodes.setMeasurements(measurements);
    if (nodeChanges.length > 0) {
      this.injector.get(FlowTransactions).commit({ nodeChanges }, { label: 'measure' });
    }
  }

  /** The handles of a node in the order of the document. The ones on one side share it evenly. */
  private place(node: Node, nodeSize: Dimensions): NodeHandleBounds {
    const handles = [...this.injector.get(HandleRegistry).handlesOf(node.id)].sort((a, b) =>
      a.element.compareDocumentPosition(b.element) & 4 /* DOCUMENT_POSITION_FOLLOWING */ ? -1 : 1,
    );
    const boundsOf = (handle: HandleDescriptor): HandleBounds => {
      const { id, type, nodeId } = handle;
      const position = handle.position();
      const neighbours = handles.filter((other) => other.position() === position);
      const share = (neighbours.indexOf(handle) + 1) / (neighbours.length + 1);
      const { x, y } = this.sizes.handle?.({ node, nodeSize, id, type, position }) ?? onSide(position, nodeSize, share);
      return { id, type, nodeId, position, x: x - HANDLE / 2, y: y - HANDLE / 2, width: HANDLE, height: HANDLE };
    };
    const ofType = (type: HandleType): HandleBounds[] | null => {
      const found = handles.filter((handle) => handle.type === type).map(boundsOf);
      return found.length > 0 ? found : null;
    };
    return { source: ofType('source'), target: ofType('target') };
  }
}
