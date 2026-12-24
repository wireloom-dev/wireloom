import {
  DestroyRef,
  Directive,
  ElementRef,
  booleanAttribute,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { addChange, modelSchemas, type JsonSchema } from '@wireloom/kernel';
import { ID_FACTORY, injectFlowRuntime, type Node, type XYPosition } from '@wireloom/primitives';
import { DropZones } from './drop-zones';
import { centreOf, freePlace } from './place';
import type { DndInsertOptions } from './types';

declare module '@wireloom/primitives' {
  interface FlowCommandMap {
    /** Adds a node. The id of the node, `null` when none was added. */
    'dnd.insert': { input: DndInsertOptions | undefined; result: string | null };
  }
}

/** How far beside a node the next one goes that would cover it, in flow units, before the grid. */
const STEP = 20;

/**
 * A place where palette items can be dropped: the flow, or any element around it or inside of it. It must be where
 * `injectFlow()` works, which says what flow the node goes to. It also registers the command `dnd.insert`.
 *
 * In the template, `#zone="wlDropZone"` names it for `nodeSourceTarget`.
 *
 * @example
 * ```html
 * <button type="button" wlNodeSource="task">Task</button>
 * <wire-loom wlDropZone [(nodes)]="nodes" />
 * ```
 */
@Directive({
  selector: '[wlDropZone]',
  exportAs: 'wlDropZone',
  host: { '[attr.data-wl-drop-over]': "over() ? '' : null" },
})
export class WlDropZone {
  /** The node types that may be added here. Without a list every type. */
  readonly dropZoneTypes = input<readonly string[]>();

  /**
   * Whether nothing can be added for now.
   *
   * @default false
   */
  readonly dropZoneDisabled = input(false, { transform: booleanAttribute });

  /**
   * What a screen reader is told when a node was added with the keyboard. Empty to say nothing.
   *
   * @default 'Node added to the diagram'
   */
  readonly dropZoneAnnouncement = input('Node added to the diagram');

  /** The element of the zone. @internal */
  readonly element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  /** The flow of the zone. @internal */
  readonly runtime = injectFlowRuntime();

  private readonly dragOver = signal(false);
  /** Whether a palette item is held over the zone, and would be added. */
  readonly over = this.dragOver.asReadonly();

  private readonly idFactory = inject(ID_FACTORY, { optional: true });

  constructor() {
    const zones = inject(DropZones);
    inject(DestroyRef).onDestroy(zones.add(this));
    const { commands } = this.runtime;
    effect((onCleanup) => {
      // One command for a flow, however many zones it has.
      if (zones.all().find(({ runtime }) => runtime.commands === commands) !== this) return;
      const types = this.dropZoneTypes();
      onCleanup(untracked(() => this.register(types)));
    });
  }

  /** Whether a node of this type would be added here. */
  accepts(type: string | undefined): boolean {
    const types = this.dropZoneTypes();
    return !this.dropZoneDisabled() && (!types || types.includes(type ?? 'default'));
  }

  /** Says whether an item is held over the zone. @internal */
  hover(over: boolean): void {
    this.dragOver.set(over);
  }

  /** Adds the item where the pointer has let go of it. @internal */
  drop(item: DndInsertOptions, client: XYPosition): Promise<string | null> {
    const position = untracked(() => this.runtime.viewport.screenToFlowPosition(client));
    return this.add(item, position, true);
  }

  private register(types: readonly string[] | undefined): () => void {
    return this.runtime.commands.register({
      id: 'dnd.insert',
      title: 'Add node',
      tool: {
        description:
          'Adds one new node to the diagram. Returns its id, or null when nothing was added. Leave position out to put it in the middle of what the user sees.',
        inputSchema: inputSchema(types),
        outputSchema: { type: ['string', 'null'] },
      },
      canExecute: () => !this.dropZoneDisabled(),
      execute: (options) => this.insert((options as DndInsertOptions | undefined) ?? {}),
    });
  }

  private insert(item: DndInsertOptions): Promise<string | null> {
    if (item.position) return this.add(item, item.position, false);
    const { viewport, options, nodes } = this.runtime;
    const snap = options.get('snapToGrid')();
    const grid = options.get('snapGrid')();
    const centre = centreOf(viewport.viewport(), viewport.size(), snap ? grid : undefined);
    // Whole steps of the grid, where there is one.
    const step = (size: number): number => (snap ? Math.ceil(STEP / size) * size : STEP);
    const place = freePlace(centre, { x: step(grid[0]), y: step(grid[1]) }, nodes.list());
    return this.add(item, place, false);
  }

  /** Writes the node in one transaction, and finds out whether it was let through. */
  private async add(item: DndInsertOptions, position: XYPosition, dropped: boolean): Promise<string | null> {
    const { events, transactions } = this.runtime;
    if (!this.accepts(item.type)) return null;
    // Whoever asks, for example an agent, has opened a transaction around this.
    const meta = transactions.openMeta() ?? {
      origin: 'user' as const,
      label: 'drop',
      // The node was let go here as by a drag of its own, so a plugin such as `wlGrouping` can take it in.
      ...(dropped && { gesture: 'node-drag' }),
    };
    // The template of a palette item may name an id. The schema of the tool lets no agent do so.
    const { id: wanted, data, ...rest } = item as DndInsertOptions & { readonly id?: string };
    const node: Node = { ...rest, data: { ...data }, id: this.newId(wanted, item), position };
    const added = new Set<string>();
    const stop = events.on('nodeChanges', (changes) => {
      for (const { id } of changes.getByType('add')) added.add(id);
    });
    try {
      if (dropped) {
        // Live, as a drag is: the node appears, and then it is let go where it is, which is one step together.
        const live = transactions.begin(meta);
        try {
          live.update({ nodeChanges: [addChange(node)] });
          if (added.has(node.id))
            live.update({ nodeChanges: [{ id: node.id, type: 'position', position, dragging: false }] });
          live.commit();
        } catch (error) {
          live.rollback();
          throw error;
        }
      } else {
        transactions.transact(() => {
          transactions.commit({ nodeChanges: [addChange(node)] });
        }, meta);
        // Inside of another transaction the write happens when its function has returned.
        if (transactions.openMeta()) await Promise.resolve();
      }
    } finally {
      stop();
    }
    return added.has(node.id) ? node.id : null;
  }

  /** An id no node has. */
  private newId(wanted: string | undefined, { type, data }: DndInsertOptions): string {
    const base = wanted ?? this.idFactory?.('node', { type, data: data ?? {} }) ?? 'node';
    const taken = (id: string): boolean => untracked(() => this.runtime.nodes.node(id)) !== undefined;
    let id = base;
    for (let number = 2; taken(id); number += 1) id = `${base}-${String(number)}`;
    return id;
  }
}

/** What an agent may send: a type, data and a place, and nothing else of a node. */
function inputSchema(types: readonly string[] | undefined): JsonSchema {
  return {
    type: 'object',
    properties: {
      type: {
        ...(types ? { type: 'string', enum: [...types] } : { type: 'string', minLength: 1, maxLength: 100 }),
        description: 'The type of the node.',
      },
      data: {
        type: 'object',
        additionalProperties: true,
        description: 'The data of the node, for example {"label": "Review"}.',
      },
      position: {
        ...modelSchemas.XYPosition,
        description: 'Where the node goes, in flow units.',
      },
    },
    ...(types && !types.includes('default') && { required: ['type'] }),
    additionalProperties: false,
  };
}
