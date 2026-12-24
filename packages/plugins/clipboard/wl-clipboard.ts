import {
  DestroyRef,
  Directive,
  booleanAttribute,
  computed,
  inject,
  input,
  numberAttribute,
  untracked,
} from '@angular/core';
import {
  addChange,
  arrayOf,
  modelSchemas,
  type JsonSchema,
  type TransactionMeta,
  type XYPosition,
} from '@wireloom/kernel';
import { ID_FACTORY, injectFlowRuntime, type FlowPartKind } from '@wireloom/primitives';
import { clipboardKeys } from './clipboard-keys';
import { fromText, toText } from './clipboard-text';
import { Clipboards, type Copied } from './clipboards';
import { clone } from './clone';
import { collect } from './collect';
import type { ClipboardContent, ClipboardFilter, ClipboardResult, FlowClipboard, PasteOptions } from './flow-clipboard';
import { centerOf, planPaste } from './plan-paste';
import { SystemClipboard } from './system-clipboard';

declare module '@wireloom/primitives' {
  interface FlowCommandMap {
    /** Copies the selected nodes. */
    'clipboard.copy': { input: undefined; result: ClipboardResult };
    /** Copies the selected nodes and deletes them. */
    'clipboard.cut': { input: undefined; result: ClipboardResult };
    /** Pastes what was copied. */
    'clipboard.paste': { input: PasteOptions | undefined; result: ClipboardResult };
    /** Adds a copy of the selected nodes beside them. */
    'clipboard.duplicate': { input: undefined; result: ClipboardResult };
  }
}

/** What a paste has found. */
interface Found {
  readonly content: ClipboardContent;
  /** The copy of this page, when it is one. */
  readonly copied?: Copied;
  /** What is the same when the same is found again. */
  readonly what: unknown;
}

const nothing: ClipboardResult = { nodes: [], edges: [] };

const noInput: JsonSchema = { type: 'object', additionalProperties: false };
const ids = arrayOf({ type: 'string' });
const outputSchema: JsonSchema = {
  type: 'object',
  properties: { nodes: ids, edges: ids },
  required: ['nodes', 'edges'],
};

/** The parts a node can be pasted on. A panel, the minimap or a button is none of them. */
const canvas: readonly FlowPartKind[] = ['pane', 'node', 'edge', 'handle', 'nodes-selection'];

/**
 * Copy, cut, paste and duplicate for the flow it is on, with the commands `clipboard.copy`, `clipboard.cut`,
 * `clipboard.paste` and `clipboard.duplicate` and their keys. Drive it with the commands, with `injectClipboard()`,
 * or in the template with `#clipboard="wlClipboard"`.
 *
 * It uses the clipboard of the system, and a memory shared by the flows of the page where that is missing or refuses.
 *
 * Inside `<wl-flow-provider>`, put it on the provider.
 *
 * @example
 * ```html
 * <wire-loom wlClipboard [(nodes)]="nodes" [(edges)]="edges" />
 * ```
 */
@Directive({
  selector: 'wire-loom[wlClipboard], [wlFlow][wlClipboard], wl-flow-provider[wlClipboard]',
  exportAs: 'wlClipboard',
  providers: clipboardKeys,
})
export class WlClipboard implements FlowClipboard {
  /**
   * How far a copy is from the original, to the right and down, in flow units. With `snapToGrid` it is made up to
   * whole steps of the grid.
   *
   * @default 20
   */
  readonly clipboardOffset = input(20, { transform: numberAttribute });

  /**
   * Where a paste goes that names no position: to the `pointer` while it is over the flow, or always to the `offset`
   * from the originals.
   *
   * @default 'pointer'
   */
  readonly clipboardPlacement = input<'pointer' | 'offset'>('pointer');

  /** Decides what may be pasted. Without it everything that is in order. */
  readonly clipboardFilter = input<ClipboardFilter>();

  /**
   * Whether the clipboard of the system is used. Without it only the flows of this page exchange nodes, and the
   * browser never asks the user for permission.
   *
   * @default true
   */
  readonly systemClipboard = input(true, { transform: booleanAttribute });

  private readonly runtime = injectFlowRuntime();
  private readonly idFactory = inject(ID_FACTORY, { optional: true });
  private readonly shared = inject(Clipboards);
  private readonly system = inject(SystemClipboard);
  private ended = false;
  /** Where the pointer is while it is over the canvas, in the browser window. */
  private pointer: XYPosition | undefined;
  /** How often the same was pasted to the same place, so that the copies do not cover each other. */
  private repeated: { readonly place: string; readonly what: unknown; readonly count: number } | undefined;

  /** Whether a node is selected, so that there is something to copy, cut or duplicate. */
  readonly canCopy = computed(() => this.runtime.selection.nodeIds().length > 0);
  /** Whether there may be something to paste. What is in the system clipboard is not known before it is read. */
  readonly canPaste = computed(
    () => this.shared.copied() !== undefined || (this.systemClipboard() && this.system.canRead),
  );

  constructor() {
    const { commands, input: samples } = this.runtime;
    const registered = this.shared.of(commands);
    registered.set(this);
    const canExecute = (): boolean => this.canCopy();
    const ends = [
      commands.register({
        id: 'clipboard.copy',
        title: 'Copy',
        tool: {
          description:
            'Copies the selected nodes, with what is inside them and the edges between them, to the clipboard of the user. Select with selection.set first. Returns the ids of what was copied.',
          inputSchema: noInput,
          outputSchema,
        },
        canExecute,
        execute: () => this.copy(),
      }),
      commands.register({
        id: 'clipboard.cut',
        title: 'Cut',
        tool: {
          description:
            'Copies the selected nodes to the clipboard of the user and deletes them with their edges. Returns the ids of what was deleted.',
          inputSchema: noInput,
          outputSchema,
          consequential: true,
        },
        canExecute,
        execute: () => this.cut(),
      }),
      commands.register({
        id: 'clipboard.paste',
        title: 'Paste',
        tool: {
          description:
            'Adds what is in the clipboard to the diagram and selects it. Returns the new ids, none when the clipboard has nothing for a diagram.',
          inputSchema: {
            type: 'object',
            properties: {
              position: {
                ...modelSchemas.XYPosition,
                description: 'Where the middle of the pasted nodes shall be, in flow units.',
              },
            },
            additionalProperties: false,
          },
          outputSchema,
        },
        canExecute: () => this.canPaste(),
        execute: (options) => this.paste(options as PasteOptions | undefined),
      }),
      commands.register({
        id: 'clipboard.duplicate',
        title: 'Duplicate',
        tool: {
          description:
            'Adds a copy of the selected nodes, with what is inside them and the edges between them, beside them and selects it. The clipboard stays as it is. Returns the new ids.',
          inputSchema: noInput,
          outputSchema,
        },
        canExecute,
        execute: () => this.duplicate(),
      }),
      ...canvas.flatMap((kind) => [
        // It leaves one part before it moves on the next, so between two nodes the place is known again at once.
        samples.onTarget(kind, 'leave', () => {
          this.pointer = undefined;
        }),
        samples.onTarget(kind, 'move', ({ event }) => {
          this.pointer = { x: event.clientX, y: event.clientY };
        }),
      ]),
    ];
    inject(DestroyRef).onDestroy(() => {
      this.ended = true;
      for (const end of ends) end();
      registered.update((clipboard) => (clipboard === this ? undefined : clipboard));
    });
  }

  /**
   * Copies the selected nodes with their children and the edges between them. Returns the ids of what was copied.
   */
  async copy(): Promise<ClipboardResult> {
    const copied = this.keep();
    if (!copied) return nothing;
    await copied.stored;
    return idsOf(copied.content);
  }

  /** Copies the selected nodes and deletes them, as one step. Returns the ids of what was deleted. */
  async cut(): Promise<ClipboardResult> {
    const { transactions, deletion, selection } = this.runtime;
    const meta = this.meta('cut');
    const copied = this.keep();
    if (!copied) return nothing;
    // Only what is in the clipboard now: a selected edge between two other nodes stays.
    const { deletedNodes, deletedEdges } = await transactions.transact(
      () => deletion.deleteElements({ nodes: copied.content.nodes.map(({ id }) => ({ id })) }),
      meta,
    );
    if (deletedNodes.length > 0) selection.setBoxActive(false);
    return idsOf({ nodes: deletedNodes, edges: deletedEdges });
  }

  /** Pastes what was copied as one step and selects it. Returns the new ids. */
  async paste({ position }: PasteOptions = {}): Promise<ClipboardResult> {
    // The agent that asks and the place of the pointer may be gone when the browser has asked the user.
    const meta = this.meta('paste');
    const pointer = this.clipboardPlacement() === 'pointer' ? this.pointer : undefined;
    const found = await this.find();
    if (!found || this.ended) return nothing;
    const { copied } = found;
    const content = this.accept(found.content, !copied);
    if (!content) return nothing;

    const { nodes, viewport, options } = this.runtime;
    let to = position ?? (pointer && viewport.screenToFlowPosition(pointer, { snapToGrid: false }));
    // Beside the originals, or in their place when they are gone, as after a cut.
    let first = 0;
    if (!to && copied?.from === this) {
      first = copied.content.nodes.some(({ id }) => nodes.node(id)) ? 1 : 0;
    } else if (!to) {
      // The place in the other flow means nothing here, so it is the middle of what is seen.
      const { width, height } = viewport.size();
      const { x, y, zoom } = viewport.viewport();
      to = { x: (width / 2 - x) / zoom, y: (height / 2 - y) / zoom };
    }
    const center = centerOf(content, options.get('nodeOrigin')());
    const delta = to ? this.onGrid({ x: to.x - center.x, y: to.y - center.y }) : { x: 0, y: 0 };
    const offset = this.offset(position ? 0 : first + this.count(found.what, to ?? center));
    return this.add(content, { x: delta.x + offset.x, y: delta.y + offset.y }, meta);
  }

  /** Adds a copy of the selected nodes beside them as one step and selects it. Returns the new ids. */
  async duplicate(): Promise<ClipboardResult> {
    const meta = this.meta('duplicate');
    const { nodes, edges } = this.runtime;
    const content = this.accept(
      untracked(() => collect(nodes, edges)),
      false,
    );
    return content ? this.add(content, this.offset(1), meta, true) : nothing;
  }

  /** The meta of the transaction around the caller, which an agent has opened, or of one of the user. */
  private meta(label: string): Partial<TransactionMeta> {
    return this.runtime.transactions.openMeta() ?? { origin: 'user', label };
  }

  /** Copies the selection to both clipboards. Nothing waits before the one of the browser is asked. */
  private keep(): Copied | undefined {
    const { nodes, edges } = this.runtime;
    const content = untracked(() => collect(nodes, edges));
    if (content.nodes.length === 0) return undefined;
    const text = this.systemClipboard() ? toText(content) : undefined;
    const stored = text === undefined ? Promise.resolve(false) : this.system.write(text);
    const copied: Copied = { content, text, stored, from: this };
    this.shared.copied.set(copied);
    return copied;
  }

  /** What is to be pasted, and whether it is the copy of this page. */
  private async find(): Promise<Found | undefined> {
    const copied = untracked(this.shared.copied);
    const kept = copied && { content: copied.content, copied, what: copied };
    // What the browser did not take is newer than what it has.
    if (!this.systemClipboard() || (copied && !(await copied.stored))) return kept;
    const text = await this.system.read();
    if (text === undefined || text === copied?.text) return kept;
    const { content, problem } = fromText(text);
    if (problem) {
      this.runtime.diagnostics.report('clipboard-content', `The text in the clipboard is not pasted: ${problem}.`);
    }
    return content && { content, what: text };
  }

  private accept(content: ClipboardContent, outside: boolean): ClipboardContent | null {
    const filter = untracked(this.clipboardFilter);
    // A copy, so that neither the filter nor what is pasted can change what is kept.
    const own = clone(content);
    const accepted = filter ? filter(own, outside) : own;
    return accepted && accepted.nodes.length > 0 ? accepted : null;
  }

  /** How often the same was pasted there before. */
  private count(what: unknown, { x, y }: XYPosition): number {
    const place = `${String(x)} ${String(y)}`;
    const last = this.repeated;
    const count = last && last.what === what && last.place === place ? last.count + 1 : 0;
    this.repeated = { what, place, count };
    return count;
  }

  private offset(times: number): XYPosition {
    const distance = this.clipboardOffset();
    return this.steps({ x: distance, y: distance }, Math.ceil, times);
  }

  private onGrid(delta: XYPosition): XYPosition {
    return this.steps(delta, Math.round);
  }

  /** A distance in whole steps of the grid, where there is one. */
  private steps({ x, y }: XYPosition, whole: (steps: number) => number, times = 1): XYPosition {
    const { options } = this.runtime;
    if (!options.get('snapToGrid')()) return { x: x * times, y: y * times };
    const [width, height] = options.get('snapGrid')();
    return { x: whole(x / width) * width * times, y: whole(y / height) * height * times };
  }

  /** Writes it in one transaction, and finds out what the interceptors and the application have let through. */
  private async add(
    content: ClipboardContent,
    delta: XYPosition,
    meta: Partial<TransactionMeta>,
    keepParents = false,
  ): Promise<ClipboardResult> {
    const { nodes, edges, events, selection, transactions } = this.runtime;
    const added = { nodes: new Set<string>(), edges: new Set<string>() };
    const stops = [
      events.on('nodeChanges', (changes) => {
        for (const { id } of changes.getByType('add')) added.nodes.add(id);
      }),
      events.on('edgeChanges', (changes) => {
        for (const { id } of changes.getByType('add')) added.edges.add(id);
      }),
    ];
    let planned: ClipboardResult = nothing;
    try {
      transactions.transact(() => {
        const plan = planPaste(content, delta, {
          has: (kind, id) => (kind === 'node' ? nodes.node(id) : edges.edge(id)) !== undefined,
          nodeCount: nodes.ids().length,
          idFactory: this.idFactory,
          parentAt: (id) => (keepParents ? nodes.geometry(id)?.positionAbsolute : undefined),
        });
        transactions.commit({ nodeChanges: plan.nodes.map(addChange) });
        // The rules of this flow, which may be another one than the edge comes from. They can look at the new nodes.
        const allowed = plan.edges.filter((edge) => transactions.canConnect(edge));
        transactions.commit({ edgeChanges: allowed.map(addChange) });
        planned = idsOf({ nodes: plan.nodes, edges: allowed });
        selection.replace(planned);
      }, meta);
      // Inside of another transaction the write happens when its function has returned.
      if (transactions.openMeta()) await Promise.resolve();
    } finally {
      for (const stop of stops) stop();
    }
    return {
      nodes: planned.nodes.filter((id) => added.nodes.has(id)),
      edges: planned.edges.filter((id) => added.edges.has(id)),
    };
  }
}

function idsOf({ nodes, edges }: ClipboardContent): ClipboardResult {
  return { nodes: nodes.map(({ id }) => id), edges: edges.map(({ id }) => id) };
}
