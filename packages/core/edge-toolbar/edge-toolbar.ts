import {
  Component,
  ViewEncapsulation,
  booleanAttribute,
  computed,
  inject,
  input,
  numberAttribute,
} from '@angular/core';
import { getEdgeToolbarTransform } from '@wireloom/kernel';
import { EDGE_CONTEXT, EdgesState, WlPortal, injectViewport, shallowEqual } from '@wireloom/primitives';
import { EdgeToolbarBox } from './edge-toolbar-box';

/** What the element of a toolbar shows. */
interface Placement {
  readonly id: string;
  readonly transform: string;
  readonly zIndex: number;
}

/*
 * The rules are those of React Flow, packages/react/src/additional-components/EdgeToolbar/EdgeToolbar.tsx at
 * 510a0c407862637b4ee4e8c43ef17174e770fce0. The edge of the place and `selectEdgeOnClick` are those of
 * Svelte Flow.
 */

/**
 * Content at a point of an edge that keeps its size when the viewport is zoomed. It is rendered in the
 * `edge-labels` layer of the flow, so a headless flow needs `wlPortalOutlet="edge-labels"`. It is stacked
 * like its edge.
 *
 * Without `isVisible` it is there while its edge is selected.
 *
 * As upstream, a drag that starts on it moves the viewport; put `wlNoPan` on the content that must not.
 *
 * The content is created where it is written, also while the toolbar is not shown; put an `@if` around what
 * is expensive. A class or a style for the box goes on an element inside. Inside a custom edge write it at
 * the top level of the template, not inside an `svg:` element. A `@defer` with a `hydrate` trigger goes inside
 * this component too: around it, inside a flow, it is not supported; see `WlPortal`.
 *
 * @example
 * ```html
 * <wl-edge-toolbar [x]="path().labelX" [y]="path().labelY"><button>Remove</button></wl-edge-toolbar>
 * ```
 */
@Component({
  selector: 'wl-edge-toolbar',
  imports: [EdgeToolbarBox, WlPortal],
  template: `@if (placement(); as at) {
    <div
      *wlPortal="'edge-labels'"
      [wlKitEdgeToolbar]="at.id"
      [selects]="selectEdgeOnClick()"
      class="angular-flow__edge-toolbar"
      [style.position]="'absolute'"
      [style.pointer-events]="'all'"
      [style.transform-origin]="'0 0'"
      [style.transform]="at.transform"
      [style.z-index]="at.zIndex"
      [attr.data-id]="at.id"
    >
      <ng-content />
    </div>
  }`,
  encapsulation: ViewEncapsulation.None,
  // The element stays where it is written and is empty.
  host: { hidden: '' },
})
export class EdgeToolbar {
  /** The edge. The edge around the toolbar by default. */
  readonly edgeId = input<string>();

  /** The point in flow coordinates. */
  readonly x = input.required({ transform: numberAttribute });

  /** The point in flow coordinates. */
  readonly y = input.required({ transform: numberAttribute });

  /** Whether the toolbar is there. By default it is while its edge is selected. */
  readonly isVisible = input<boolean>();

  /**
   * Which side of the toolbar is at `x`.
   *
   * @default 'center'
   */
  readonly alignX = input<'left' | 'center' | 'right'>('center');

  /**
   * Which side of the toolbar is at `y`.
   *
   * @default 'center'
   */
  readonly alignY = input<'top' | 'center' | 'bottom'>('center');

  /**
   * Whether a click in the toolbar selects the edge.
   *
   * @default false
   */
  readonly selectEdgeOnClick = input(false, { transform: booleanAttribute });

  private readonly edges = inject(EdgesState);
  // `null` inside a flow that is itself inside an edge.
  private readonly around = inject(EDGE_CONTEXT, { optional: true });
  private readonly viewport = injectViewport();
  // A pan does not change it, so the placement is not computed again while the flow is panned.
  private readonly zoom = computed(() => this.viewport().zoom);

  /** The edge of the toolbar while it is there. Reads neither the viewport nor the nodes. */
  private readonly shown = computed(() => {
    const given = this.edgeId();
    const id = given === undefined || given === '' ? (this.around?.id() ?? '') : given;
    const edge = this.edges.edge(id);
    return edge && (this.isVisible() ?? edge.selected === true) ? id : undefined;
  });

  /** Reads the zoom, the z-index and the nodes only while the toolbar is there. */
  protected readonly placement = computed(
    (): Placement | undefined => {
      const id = this.shown();
      if (id === undefined) return undefined;
      // The edge around the toolbar is not drawn until its nodes are measured, and has no point to give before.
      if (this.around?.id() === id && !this.edges.endpoints(id)) return undefined;
      return {
        id,
        transform: getEdgeToolbarTransform(this.x(), this.y(), this.zoom(), this.alignX(), this.alignY()),
        zIndex: this.edges.zIndex(id),
      };
    },
    { equal: (a, b) => a === b || (a !== undefined && b !== undefined && shallowEqual(a, b)) },
  );
}
