import {
  DestroyRef,
  Directive,
  ElementRef,
  Injector,
  effect,
  inject,
  input,
  runInInjectionContext,
  untracked,
  type OnInit,
  type Provider,
} from '@angular/core';
import type { Node } from '@wireloom/kernel';
import { ElementRegistry, FlowMeasurer, FlowOptions, NodesState } from '../contracts';
import { NODE_BEHAVIORS, NODE_CONTEXT, NODE_ID } from '../tokens';
import type { NodeContext, Unregister } from '../types';
import { injectExtensions } from '../utils/extensions';
import { HostWriter } from './host-writer';
import { createNodeContext } from './node-context';
import { createStyleReader } from './node-style';

/** Whether nothing has changed that may put the handles somewhere else. */
const hasSameLook = (a: Node, b: Node): boolean =>
  a === b || (a.type === b.type && a.sourcePosition === b.sourcePosition && a.targetPosition === b.targetPosition);

/** What everything inside the element of a node can inject. Angular does not inherit providers. */
export const nodeProviders: Provider[] = [
  { provide: NODE_ID, useFactory: () => inject(WlNodeView).id },
  { provide: NODE_CONTEXT, useFactory: () => inject(WlNodeView).context },
];

/**
 * Shows a node that is in the flow already, from an array or from `addNodes()`, on an element or a component of
 * the application. It needs the id and defines nothing; `wlNode` is for a node that the template itself defines.
 *
 * It writes the transform, the stacking order, a fixed size and the `style` of the node to its element, and
 * hides the element until the size of the node is known. For styling, the element has the classes `selected`,
 * `dragging`, `draggable`, `selectable`, `connectable` and `parent` while they hold; nothing reads them.
 *
 * Needs `primitives.css`, or the stylesheet of the kit.
 *
 * @example
 * ```html
 * @for (id of nodes.ids(); track id) {
 *   <app-task-card wlNodeView [id]="id" />
 * }
 * ```
 */
@Directive({
  selector: '[wlNodeView]',
  exportAs: 'wlNodeView',
  host: { class: 'wl-node' },
  providers: nodeProviders,
})
export class WlNodeView implements OnInit {
  private readonly nodes = inject(NodesState);
  private readonly options = inject(FlowOptions);
  private readonly injector = inject(Injector);
  private readonly behaviors = injectExtensions(NODE_BEHAVIORS);

  /** The id. It must be unique in the flow. */
  readonly id = input.required<string>();

  private ownContext: NodeContext | undefined;

  /** What the flow knows about the node, one signal per property. `injectNodeContext()` returns it inside the node. */
  get context(): NodeContext {
    return (this.ownContext ??= createNodeContext(this.id, this.nodes, this.options));
  }

  constructor() {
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
