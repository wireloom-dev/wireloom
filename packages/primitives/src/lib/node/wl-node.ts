import {
  DestroyRef,
  Directive,
  ElementRef,
  Injector,
  effect,
  inject,
  input,
  model,
  output,
  runInInjectionContext,
  untracked,
  type OnInit,
} from '@angular/core';
import type { Node, XYPosition } from '@wireloom/kernel';
import { DirectiveSources, ElementRegistry, FlowMeasurer, FlowOptions, NodesState } from '../contracts';
import { ENTITY_ORIGIN, NODE_BEHAVIORS, NODE_CONTEXT, NODE_ID } from '../tokens';
import type { BooleanInput, NodeContext, NumberInput, Unregister } from '../types';
import { toOptionalBoolean, toOptionalNumber } from '../utils/coerce';
import { injectExtensions } from '../utils/extensions';
import { HostWriter } from './host-writer';
import { createNodeContext } from './node-context';
import { createStyleReader } from './node-style';

/** Whether nothing has changed that may put the handles somewhere else. */
const hasSameLook = (a: Node, b: Node): boolean =>
  a === b || (a.type === b.type && a.sourcePosition === b.sourcePosition && a.targetPosition === b.targetPosition);

/**
 * Makes an element or a component a node: it is placed, dragged, selected and measured by the flow.
 *
 * It writes the transform, the stacking order, a fixed size and the `style` of the node to its element, and
 * hides the element until the size of the node is known. For styling, the element has the classes `selected`,
 * `dragging`, `draggable`, `selectable`, `connectable` and `parent` while they hold; nothing reads them.
 *
 * Needs `primitives.css`, or the stylesheet of the kit.
 *
 * @example
 * ```html
 * <app-task-card wlNode [id]="task.id" [(position)]="task.position" [(selected)]="task.selected" />
 * ```
 */
@Directive({
  selector: '[wlNode]',
  exportAs: 'wlNode',
  host: { class: 'wl-node' },
  providers: [
    { provide: NODE_ID, useFactory: () => inject(WlNode).id },
    { provide: NODE_CONTEXT, useFactory: () => inject(WlNode).context },
  ],
})
export class WlNode implements OnInit {
  private readonly nodes = inject(NodesState);
  private readonly options = inject(FlowOptions);
  private readonly injector = inject(Injector);
  private readonly behaviors = injectExtensions(NODE_BEHAVIORS);

  /** The id. It must be unique in the flow. */
  readonly id = input.required<string>();

  /** The position in flow coordinates, or relative to the parent. A drag writes it back. */
  readonly position = model<XYPosition>({ x: 0, y: 0 });

  /** Whether the node is selected. A click writes it back. */
  readonly selected = model(false);

  /** The type: a name for styles, for gestures and for a node type of the kit. */
  readonly type = input<Node['type']>();

  /** The data of the application. */
  readonly data = input<Node['data']>();

  /** The parent. The position is relative to it. */
  readonly parentId = input<Node['parentId']>();

  /** A fixed width in pixels. A resize writes it back with `[(width)]`. */
  readonly width = input<number | undefined, NumberInput>(undefined, { transform: toOptionalNumber });

  /** When a resize has given the node a width. */
  readonly widthChange = output<number>();

  /** A fixed height in pixels. A resize writes it back with `[(height)]`. */
  readonly height = input<number | undefined, NumberInput>(undefined, { transform: toOptionalNumber });

  /** When a resize has given the node a height. */
  readonly heightChange = output<number>();

  /** The width until the node is measured, for the server. */
  readonly initialWidth = input<number | undefined, NumberInput>(undefined, { transform: toOptionalNumber });

  /** The height until the node is measured, for the server. */
  readonly initialHeight = input<number | undefined, NumberInput>(undefined, { transform: toOptionalNumber });

  /** Whether the node is hidden. */
  readonly hidden = input<boolean | undefined, BooleanInput>(undefined, { transform: toOptionalBoolean });

  /** Whether the node can be dragged. The option `nodesDraggable` by default. */
  readonly draggable = input<boolean | undefined, BooleanInput>(undefined, { transform: toOptionalBoolean });

  /** Whether the node can be selected. The option `elementsSelectable` by default. */
  readonly selectable = input<boolean | undefined, BooleanInput>(undefined, { transform: toOptionalBoolean });

  /** Whether the handles can be connected. The option `nodesConnectable` by default. */
  readonly connectable = input<boolean | undefined, BooleanInput>(undefined, { transform: toOptionalBoolean });

  /** Whether the user can delete the node. `true` by default. */
  readonly deletable = input<boolean | undefined, BooleanInput>(undefined, { transform: toOptionalBoolean });

  /** Whether the node can be focused. The option `nodesFocusable` by default. */
  readonly focusable = input<boolean | undefined, BooleanInput>(undefined, { transform: toOptionalBoolean });

  /** A selector of the part the node can be dragged by. Prefer the directive `wlDragHandle`. */
  readonly dragHandle = input<Node['dragHandle']>();

  /** The area the node must stay in; `parent` for the area of its parent. */
  readonly extent = input<Node['extent']>();

  /** Whether the parent grows when the node is dragged to its edge. */
  readonly expandParent = input<boolean | undefined, BooleanInput>(undefined, { transform: toOptionalBoolean });

  /** The point of the node the position refers to. The option `nodeOrigin` by default. */
  readonly origin = input<Node['origin']>();

  /** The stacking order. */
  readonly zIndex = input<number | undefined, NumberInput>(undefined, { transform: toOptionalNumber });

  /** The side of source handles that have no position of their own. */
  readonly sourcePosition = input<Node['sourcePosition']>();

  /** The side of target handles that have no position of their own. */
  readonly targetPosition = input<Node['targetPosition']>();

  /** The handles until the node is measured, for edges in the HTML of the server. */
  readonly handles = input<Node['handles']>();

  /** The label for assistive technology. */
  readonly ariaLabel = input<Node['ariaLabel']>();

  /** The role for assistive technology. */
  readonly ariaRole = input<Node['ariaRole']>();

  private ownContext: NodeContext | undefined;

  /** What the flow knows about the node, one signal per property. `injectNodeContext()` returns it inside the node. */
  get context(): NodeContext {
    return (this.ownContext ??= createNodeContext(this.id, this.nodes, this.options));
  }

  constructor() {
    if (inject(ENTITY_ORIGIN) === 'directive') inject(DirectiveSources).defineNode(this);

    const element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    const destroyRef = inject(DestroyRef);
    const elements = inject(ElementRegistry);
    destroyRef.onDestroy(elements.register(element, () => ({ kind: 'node', id: this.id() })));
    // A press on a node that can be dragged is never a press on the pane, wherever it lands inside the node.
    destroyRef.onDestroy(elements.registerBoundary(element, 'nopan', () => this.isDraggable()));

    this.follow(element);
  }

  /** Runs what `provideNodeBehavior()` has registered, once the node has its id. */
  ngOnInit(): void {
    for (const behavior of this.behaviors) runInInjectionContext(this.injector, behavior);
  }

  /**
   * Writes the state of the node to its element, has the element measured, and measured again when the handles may
   * be somewhere else. One effect, because each costs every node of the flow.
   */
  private follow(element: HTMLElement): void {
    const measurer = inject(FlowMeasurer);
    const writer = new HostWriter();
    const styleOf = createStyleReader();
    const selectable = this.options.get('elementsSelectable');
    const connectable = this.options.get('nodesConnectable');

    let observed: { readonly id: string; readonly end: Unregister } | undefined;
    let before: { readonly node: Node; readonly known: boolean } | undefined;
    inject(DestroyRef).onDestroy(() => observed?.end());

    effect(() => {
      const id = this.id();
      const node = this.nodes.node(id);
      const geometry = this.nodes.geometry(id);
      const known = this.nodes.measured(id) !== undefined;

      writer.writeStyles(styleOf(node, geometry, known));
      const classes: string[] = [];
      if (node?.selected) classes.push('selected');
      if (node?.dragging) classes.push('dragging');
      if (this.isDraggable()) classes.push('draggable');
      if (node?.selectable ?? selectable()) classes.push('selectable');
      if (node?.connectable ?? connectable()) classes.push('connectable');
      if (geometry?.isParent) classes.push('parent');
      writer.writeClasses(classes);

      untracked(() => {
        if (observed?.id !== id) {
          observed?.end();
          observed = { id, end: measurer.observeNode(id, element) };
        }
        if (!node) return;
        // A node that was removed and added again under its id has lost its measurement, not its element.
        if (before && (!hasSameLook(before.node, node) || (before.known && !known))) measurer.request([id]);
        before = { node, known };
      });
    });
  }

  private isDraggable(): boolean {
    return this.nodes.node(this.id())?.draggable ?? this.options.get('nodesDraggable')();
  }
}
