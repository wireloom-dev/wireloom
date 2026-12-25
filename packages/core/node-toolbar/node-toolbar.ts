import { Component, ViewEncapsulation, computed, inject, input, numberAttribute } from '@angular/core';
import {
  Position,
  boxToRect,
  getBoundsOfBoxes,
  getNodeToolbarTransform,
  nodeHasDimensions,
  type Align,
  type Box,
} from '@wireloom/kernel';
import { NODE_ID, NodesState, WlNoPan, WlPortal, injectViewport, shallowEqual } from '@wireloom/primitives';

/** What the element of a toolbar shows. */
interface Placement {
  readonly ids: string;
  readonly transform: string;
  readonly zIndex: number;
}

/*
 * The rules are those of React Flow, packages/react/src/additional-components/NodeToolbar/NodeToolbar.tsx at
 * 510a0c407862637b4ee4e8c43ef17174e770fce0.
 */

/**
 * Content beside a node, or beside several, that keeps its size when the viewport is zoomed. It is rendered in
 * the `root` layer of the flow, outside the viewport, so a headless flow needs `wlPortalOutlet="root"`.
 *
 * Without `isVisible` it is there while its node is selected and no other node is.
 *
 * A drag that starts on it does not move the viewport, as upstream.
 *
 * The content is created where it is written, also while the toolbar is not shown; put an `@if` around what
 * is expensive. A class or a style for the box goes on an element inside. A `@defer` with a `hydrate` trigger
 * goes inside this component too: around it, inside a flow, it is not supported; see `WlPortal`.
 *
 * @example
 * ```html
 * <wl-node-toolbar position="right"><button>Copy</button></wl-node-toolbar>
 * ```
 */
@Component({
  selector: 'wl-node-toolbar',
  imports: [WlNoPan, WlPortal],
  template: `@if (placement(); as at) {
    <div
      *wlPortal="'root'"
      wlNoPan
      class="angular-flow__node-toolbar"
      [style.position]="'absolute'"
      [style.transform]="at.transform"
      [style.z-index]="at.zIndex"
      [attr.data-id]="at.ids"
    >
      <ng-content />
    </div>
  }`,
  encapsulation: ViewEncapsulation.None,
  // The element stays where it is written and is empty.
  host: { hidden: '' },
})
export class NodeToolbar {
  /** The node or the nodes. The node around the toolbar by default. */
  readonly nodeId = input<string | readonly string[]>();

  /** Whether the toolbar is there. By default it is while its node is the only one selected. */
  readonly isVisible = input<boolean>();

  /**
   * The side of the node.
   *
   * @default 'top'
   */
  readonly position = input<Position>(Position.Top);

  /**
   * The distance to the node in pixels.
   *
   * @default 10
   */
  readonly offset = input(10, { transform: numberAttribute });

  /**
   * Where on the side.
   *
   * @default 'center'
   */
  readonly align = input<Align>('center');

  private readonly nodes = inject(NodesState);
  // `null` inside a flow that is itself inside a node.
  private readonly around = inject(NODE_ID, { optional: true });
  private readonly viewport = injectViewport();

  private readonly ids = computed(
    () => {
      const given = this.nodeId();
      const ids =
        typeof given === 'object' ? given : [given === undefined || given === '' ? (this.around?.() ?? '') : given];
      return ids.filter((id) => this.nodes.node(id) !== undefined);
    },
    { equal: shallowEqual },
  );

  private readonly visible = computed(() => {
    const ids = this.ids();
    const [first] = ids;
    if (first === undefined) return false;
    return (
      this.isVisible() ??
      (ids.length === 1 && this.nodes.node(first)?.selected === true && this.nodes.selectedIds().length === 1)
    );
  });

  /** Reads the viewport only while the toolbar is there, so a hidden one costs nothing when the flow moves. */
  protected readonly placement = computed(
    (): Placement | undefined => {
      if (!this.visible()) return undefined;
      const ids = this.ids();
      let bounds: Box | undefined;
      let zIndex = -Infinity;
      for (const id of ids) {
        const geometry = this.nodes.geometry(id);
        if (!geometry) continue;
        const node = this.nodes.internalNode(id);
        // Such a node is not shown until it is measured, and nobody knows yet where its sides are. A hidden one
        // is never measured, and counts with its position as upstream.
        if (node && !node.hidden && !nodeHasDimensions(node)) return undefined;
        bounds = bounds ? getBoundsOfBoxes(bounds, geometry.bounds) : geometry.bounds;
        zIndex = Math.max(zIndex, geometry.z + 1);
      }
      if (!bounds) return undefined;
      return {
        ids: ids.join(' '),
        transform: getNodeToolbarTransform(
          boxToRect(bounds),
          this.viewport(),
          this.position(),
          this.offset(),
          this.align(),
        ),
        zIndex,
      };
    },
    { equal: (a, b) => a === b || (a !== undefined && b !== undefined && shallowEqual(a, b)) },
  );
}
