import {
  DestroyRef,
  Directive,
  ElementRef,
  Injector,
  computed,
  inject,
  input,
  runInInjectionContext,
  type DoCheck,
  type OnInit,
  type Provider,
  type Signal,
} from '@angular/core';
import type { Node } from '@wireloom/kernel';
import { ElementRegistry, FlowMeasurer, FlowOptions, FlowWriter, NodesState } from '../contracts';
import { NODE_BEHAVIORS, NODE_CONTEXT, NODE_ID } from '../tokens';
import type { NodeContext, Unregister } from '../types';
import { injectExtensions } from '../utils/extensions';
import { FLOW_SERVICES } from '../utils/flow-services';
import { announceNodeId } from '../utils/node-followers';
import { HostWriter } from './host-writer';
import { createNodeContext } from './node-context';
import { createStyleReader } from './node-style';

/** Whether nothing has changed that may put the handles somewhere else. */
const hasSameLook = (a: Node, b: Node): boolean =>
  a === b || (a.type === b.type && a.sourcePosition === b.sourcePosition && a.targetPosition === b.targetPosition);

interface Interaction {
  readonly draggable: boolean;
  readonly selectable: boolean;
  readonly connectable: boolean;
}

const interactions = new WeakMap<FlowOptions, Signal<Interaction>>();

/** What the nodes of a flow can do that do not say it themselves: one signal for all of them. */
function interactionOf(options: FlowOptions, writer: FlowWriter): Signal<Interaction> {
  let interaction = interactions.get(options);
  if (!interaction) {
    interaction = computed(() => ({
      draggable: options.get('nodesDraggable')(),
      selectable: options.get('elementsSelectable')(),
      connectable: options.get('nodesConnectable')(),
    }));
    interactions.set(options, interaction);
    writer.follow('node', interaction);
  }
  return interaction;
}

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
export class WlNodeView implements OnInit, DoCheck {
  private readonly flow = inject(FLOW_SERVICES);
  private readonly nodes = this.flow.get(NodesState);
  private readonly options = this.flow.get(FlowOptions);
  private readonly writer = this.flow.get(FlowWriter);
  private readonly interaction = interactionOf(this.options, this.writer);
  private readonly injector = inject(Injector);
  private readonly behaviors = injectExtensions(NODE_BEHAVIORS);

  /** The id. It must be unique in the flow. */
  readonly id = input.required<string>();

  private ownContext: NodeContext | undefined;
  /** Everything that is written to the element, in order. Not a list that grows, which takes room for 17. */
  private writes: readonly (() => void)[] = [];
  private shown: { readonly id: string; readonly end: Unregister } | undefined;

  /** What the flow knows about the node, one signal per property. `injectNodeContext()` returns it inside the node. */
  get context(): NodeContext {
    return (this.ownContext ??= createNodeContext(this.id, this.nodes, this.options));
  }

  constructor() {
    const element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    const destroyRef = inject(DestroyRef);
    const elements = this.flow.get(ElementRegistry);
    destroyRef.onDestroy(elements.register(element, () => ({ kind: 'node', id: this.id() })));
    // A press on a node that can be dragged is never a press on the pane, wherever it lands inside the node.
    destroyRef.onDestroy(elements.registerBoundary(element, 'nopan', () => this.isDraggable()));

    const end = this.follow(element);
    destroyRef.onDestroy(() => {
      this.shown?.end();
      end();
    });
  }

  /** Runs what `provideNodeBehavior()` has registered, once the node has its id. */
  ngOnInit(): void {
    for (const behavior of this.behaviors) runInInjectionContext(this.injector, behavior);
  }

  /** Shows another node when the id is another one. Not `ngOnChanges`, for which Angular notes every input of every node. */
  ngDoCheck(): void {
    if (this.shown?.id !== this.id()) this.show();
  }

  /**
   * Adds to what is written to the element of the node: a function that runs when the element is made, and again
   * when the node, its place, its size or an option of all nodes has changed. For a directive or a component on the
   * same element, in its constructor. It costs less than an `effect`, because one pass writes all nodes of the flow.
   *
   * @param write - reads the node and writes to the element. It runs outside of a reactive context.
   */
  alsoWrite(write: () => void): void {
    this.writes = this.writes.concat(write);
  }

  private show(): void {
    const id = this.id();
    this.shown?.end();
    const end = this.writer.write('node', id, () => {
      for (const write of this.writes) write();
    });
    this.shown = { id, end };
  }

  /**
   * Writes the state of the node to its element, has the element measured, and measured again when the handles may
   * be somewhere else.
   *
   * @returns ends the measurements
   */
  private follow(element: HTMLElement): Unregister {
    const measurer = this.flow.get(FlowMeasurer);
    const writer = new HostWriter();
    const styleOf = createStyleReader();
    const { interaction } = this;
    const announce = announceNodeId(this.id);

    let observed: { readonly id: string; readonly end: Unregister } | undefined;
    let before: { readonly node: Node; readonly known: boolean } | undefined;

    this.alsoWrite(() => {
      const id = this.id();
      const node = this.nodes.node(id);
      const geometry = this.nodes.geometry(id);
      const known = this.nodes.measured(id) !== undefined;

      writer.writeStyles(styleOf(node, geometry, known));
      const { draggable, selectable, connectable } = interaction();
      const classes: string[] = [];
      if (node?.selected) classes.push('selected');
      if (node?.dragging) classes.push('dragging');
      if (node?.draggable ?? draggable) classes.push('draggable');
      if (node?.selectable ?? selectable) classes.push('selectable');
      if (node?.connectable ?? connectable) classes.push('connectable');
      if (geometry?.isParent) classes.push('parent');
      writer.writeClasses(classes);

      if (observed?.id !== id) {
        const isAnother = observed !== undefined;
        observed?.end();
        observed = { id, end: measurer.observeNode(id, element) };
        if (isAnother) announce();
      }
      if (!node) return;
      // A node that was removed and added again under its id has lost its measurement, not its element.
      if (before && (!hasSameLook(before.node, node) || (before.known && !known))) measurer.request([id]);
      before = { node, known };
    });
    return () => observed?.end();
  }

  private isDraggable(): boolean {
    return this.nodes.node(this.id())?.draggable ?? this.interaction().draggable;
  }
}
