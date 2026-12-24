import { computed, effect, inject, isSignal, signal, untracked, type Signal } from '@angular/core';
import { getHandlePosition, type Edge, type Node } from '@wireloom/kernel';
import { DirectiveSources, EdgesState, HandleRegistry, NodesState } from '../contracts';
import type { EdgeDirectiveInputs, NodeDirectiveInputs, Unregister } from '../types';
import { shallowEqual } from '../utils/shallow-equal';

/** What the flow writes to a node and the directive has no input for. The values live as long as the directive. */
const runtimeFields = ['dragging', 'resizing', 'measured'] as const satisfies readonly (keyof Node)[];

/** The inputs of both directives that are fields of the entity by the same name. A directive has some of them. */
const inputFields = [
  'selected',
  'type',
  'data',
  'hidden',
  'selectable',
  'deletable',
  'focusable',
  'zIndex',
  'ariaLabel',
  'ariaRole',
  'parentId',
  'width',
  'height',
  'initialWidth',
  'initialHeight',
  'draggable',
  'connectable',
  'dragHandle',
  'extent',
  'expandParent',
  'origin',
  'sourcePosition',
  'targetPosition',
  'handles',
  'source',
  'target',
  'sourceHandle',
  'targetHandle',
  'animated',
  'reconnectable',
  'interactionWidth',
  'markerStart',
  'markerEnd',
  'pathOptions',
] as const satisfies readonly (keyof NodeDirectiveInputs | keyof EdgeDirectiveInputs)[];

/** One object for all nodes without data, so that nothing that reads `data` runs when such a node moves. */
const noData = {};

/**
 * The fields that have a value, from an entity or from the inputs of a directive. An input the application
 * leaves alone is no field, as in an object it would have written.
 */
function pick(source: object, names: readonly string[]): object {
  const found: Record<string, unknown> = {};
  for (const name of names) {
    const value = (source as Record<string, unknown>)[name];
    const field: unknown = isSignal(value) ? value() : value;
    if (field !== undefined) found[name] = field;
  }
  return found;
}

/** The inputs of a directive as the node or the edge, and changes to it as writes to the models of the directive. */
export class DefaultDirectiveSources extends DirectiveSources {
  private readonly nodes = inject(NodesState);
  private readonly edges = inject(EdgesState);
  private readonly handles = inject(HandleRegistry);

  /** What the directives of this pass define. */
  private readonly arrived = new Set<() => void>();
  private readonly arrivals = signal({});

  constructor() {
    super();
    // All at once: whatever is counted over the declared nodes is counted again after each one that comes, and
    // the directive of the next one would read it.
    effect(() => {
      this.arrivals();
      untracked(() => {
        for (const arrive of this.arrived) arrive();
        this.arrived.clear();
      });
    });
  }

  override defineNode(node: NodeDirectiveInputs): void {
    this.follow(node.id, (id) => {
      const runtime = signal<Pick<Node, (typeof runtimeFields)[number]>>({}, { equal: shallowEqual });
      return this.nodes.attach({
        read: computed((): Node => {
          const own = runtime();
          return {
            data: noData,
            ...(!own.measured && this.placedHandles(id, node)),
            ...pick(node, inputFields),
            ...own,
            position: node.position(),
            id,
          };
        }),
        write: (next) => {
          runtime.set(pick(next, runtimeFields));
          node.position.set(next.position);
          node.selected.set(next.selected ?? false);
          // The size is the application's: it comes back through the input, or it does not.
          for (const side of ['width', 'height'] as const) {
            const size = next[side];
            if (size !== undefined && size !== node[side]()) node[`${side}Change`].emit(size);
          }
        },
      });
    });
  }

  override defineEdge(edge: EdgeDirectiveInputs): void {
    this.follow(edge.id, (id) =>
      this.edges.attach({
        read: computed((): Edge => ({ source: '', target: '', ...pick(edge, inputFields), id })),
        write: ({ selected = false }) => {
          edge.selected.set(selected);
        },
      }),
    );
  }

  /**
   * Defines an entity as long as its directive exists. The effect runs when the directive has its inputs, on the
   * server too. Another id ends the entity and starts one.
   */
  private follow(id: Signal<string>, attach: (id: string) => Unregister): void {
    effect((onCleanup) => {
      const current = id();
      let detach: Unregister | undefined;
      const arrive = (): void => {
        detach = attach(current);
      };
      this.arrived.add(arrive);
      this.arrivals.set({});
      onCleanup(() => {
        this.arrived.delete(arrive);
        untracked(() => detach?.());
      });
    });
  }

  /**
   * Where the handles in the template are until they are measured, for the HTML of the server: in the middle
   * of their side. Without a size there is no side.
   */
  private placedHandles(nodeId: string, node: NodeDirectiveInputs): Pick<Node, 'handles'> {
    const width = node.width() ?? node.initialWidth();
    const height = node.height() ?? node.initialHeight();
    const handles = this.handles.handlesOf(nodeId);
    if (!width || !height || !handles[0]) return {};
    const geometry = { positionAbsolute: { x: 0, y: 0 }, dimensions: { width, height } };
    return {
      handles: handles.map(({ id, type, position }) => ({
        id,
        type,
        position: position(),
        ...getHandlePosition(geometry, null, position()),
        width: 0,
        height: 0,
      })),
    };
  }
}
