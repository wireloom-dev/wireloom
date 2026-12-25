import {
  DestroyRef,
  Directive,
  computed,
  inject,
  input,
  numberAttribute,
  signal,
  untracked,
  type WritableSignal,
} from '@angular/core';
import {
  coalesce,
  mergeTransactions,
  type CommittedTransaction,
  type EdgeChange,
  type JsonSchema,
  type NodeChange,
  type Transaction,
  type TransactionChanges,
} from '@wireloom/kernel';
import { injectFlowEvent, injectFlowRuntime } from '@wireloom/primitives';
import type { FlowHistory, HistoryFilter, HistoryGroup } from './flow-history';
import { Histories } from './histories';
import { historyKeys } from './history-keys';
import { joinFieldEdits } from './join-field-edits';
import { joinKeyMoves } from './join-key-moves';
import { orphans } from './orphans';
import { ownPart } from './own-part';

declare module '@wireloom/primitives' {
  interface FlowCommandMap {
    /** Takes back the last step. `true` when something was taken back. */
    'history.undo': { input: undefined; result: boolean };
    /** Brings back the step that was taken back last. `true` when something was brought back. */
    'history.redo': { input: undefined; result: boolean };
  }
}

/** The transactions one undo takes back, in the order they were committed. */
type Step = readonly CommittedTransaction[];
type Stack = WritableSignal<readonly Step[]>;

const joinEdits: HistoryGroup = (...step) => joinKeyMoves(...step) || joinFieldEdits(...step);

const noInput: JsonSchema = { type: 'object', additionalProperties: false };

const changesOf = ({ nodeChanges, edgeChanges }: TransactionChanges): readonly (NodeChange | EdgeChange)[] => [
  ...nodeChanges,
  ...edgeChanges,
];

const isEmpty = (changes: TransactionChanges): boolean =>
  changesOf(changes).length === 0 && !changes.nodeOrder && !changes.edgeOrder;

/** What a node or an edge has only while somebody handles it, and the size the browser has found out. */
const passing: ReadonlySet<string> = new Set(['selected', 'dragging', 'resizing', 'measured']);

/** Whether somebody sees the diagram change, and not only the selection. */
const isVisible = (changes: TransactionChanges): boolean =>
  changes.nodeOrder !== undefined ||
  changes.edgeOrder !== undefined ||
  changesOf(changes).some((change) => {
    switch (change.type) {
      case 'select':
        return false;
      case 'position':
        return change.position !== undefined;
      case 'dimensions':
        return Boolean(change.setAttributes);
      case 'update':
        return [...Object.keys(change.item), ...(change.unset ?? [])].some((field) => !passing.has(field));
      default:
        return true;
    }
  });

/** The flow writes down the sizes the browser has found out, and lets the parents of the nodes grow with them. */
const isMeasurement = (transaction: CommittedTransaction): boolean =>
  transaction.meta.label === 'measure' &&
  transaction.nodeChanges.some((change) => change.type === 'dimensions' && !change.setAttributes);

/**
 * Undo and redo for the flow it is on, with the commands `history.undo` and `history.redo` and their keys. Drive it
 * with the commands, with `injectHistory()`, or in the template with `#history="wlHistory"`.
 *
 * Inside `<wl-flow-provider>`, put it on the provider.
 *
 * @example
 * ```html
 * <wire-loom wlHistory [historyLimit]="50" [(nodes)]="nodes" [(edges)]="edges" />
 * ```
 */
@Directive({
  selector: 'wire-loom[wlHistory], [wlFlow][wlHistory], wl-flow-provider[wlHistory]',
  exportAs: 'wlHistory',
  providers: historyKeys,
})
export class WlHistory implements FlowHistory {
  /**
   * How many steps are kept. The oldest one is dropped for a new one.
   *
   * @default 100
   */
  readonly historyLimit = input(100, { transform: numberAttribute });

  /** Which transactions become a step. Without it all of the user, the application and an agent. */
  readonly historyFilter = input<HistoryFilter>();

  /**
   * Which transactions belong to the step before them.
   *
   * @default what `joinKeyMoves` or `joinFieldEdits` joins
   */
  readonly historyGroup = input<HistoryGroup>(joinEdits);

  private readonly runtime = injectFlowRuntime();
  private readonly done: Stack = signal([]);
  private readonly undone: Stack = signal([]);
  /** What was selected since the last step, as one transaction. The next step or undo takes it along. */
  private selected: CommittedTransaction | undefined;
  /** The transaction the next one may be joined with. */
  private last: { readonly transaction: CommittedTransaction; readonly time: number } | undefined;

  /** Whether there is a step to take back. */
  readonly canUndo = computed(() => this.done().length > 0);
  /** Whether there is a step to bring back. */
  readonly canRedo = computed(() => this.undone().length > 0);

  constructor() {
    const { commands } = this.runtime;
    const registered = inject(Histories).of(commands);
    registered.set(this);
    injectFlowEvent('transaction', (transaction) => {
      this.record(transaction);
    });
    const ends = [
      commands.register({
        id: 'history.undo',
        title: 'Undo',
        tool: {
          description:
            'Takes back the last step in the diagram, whoever made it: the user, the application or you. Returns true when something was taken back. history.redo brings it back.',
          inputSchema: noInput,
          outputSchema: { type: 'boolean' },
        },
        canExecute: () => this.canUndo(),
        execute: () => this.undo(),
      }),
      commands.register({
        id: 'history.redo',
        title: 'Redo',
        tool: {
          description:
            'Brings back the step history.undo took back last, as long as nothing else was changed since. Returns true when something was brought back.',
          inputSchema: noInput,
          outputSchema: { type: 'boolean' },
        },
        canExecute: () => this.canRedo(),
        execute: () => this.redo(),
      }),
    ];
    inject(DestroyRef).onDestroy(() => {
      for (const end of ends) end();
      registered.update((history) => (history === this ? undefined : history));
    });
  }

  /** Takes back the last step. Returns `true` when something was taken back. */
  undo(): boolean {
    return untracked(() => this.move(this.done, this.undone, 'history.undo'));
  }

  /** Brings back the step that was taken back last. Returns `true` when something was brought back. */
  redo(): boolean {
    return untracked(() => this.move(this.undone, this.done, 'history.redo'));
  }

  /** Forgets every step, for example after another document was loaded. */
  clear(): void {
    this.done.set([]);
    this.undone.set([]);
    this.selected = undefined;
    this.last = undefined;
  }

  private record(transaction: CommittedTransaction): void {
    const { origin } = transaction.meta;
    if (['history', 'remote', 'derived'].includes(origin) || isMeasurement(transaction)) return;
    if (this.historyFilter()?.(transaction) === false) return;

    if (!isVisible(transaction)) {
      // Joined, so that somebody who only looks around does not fill the memory.
      this.selected = this.selected ? coalesce(mergeTransactions([this.selected, transaction])) : transaction;
      this.last = undefined;
      return;
    }
    const time = this.runtime.clock.now();
    const joins =
      this.last !== undefined && this.historyGroup()(this.last.transaction, transaction, time - this.last.time);
    const step: Step = this.selected ? [this.selected, transaction] : [transaction];
    this.done.update((steps) => {
      const next = joins ? [...steps.slice(0, -1), [...(steps.at(-1) ?? []), ...step]] : [...steps, step];
      return next.slice(Math.max(0, next.length - this.historyLimit()));
    });
    this.undone.set([]);
    this.selected = undefined;
    this.last = { transaction, time };
  }

  /**
   * Inverts the last step of one stack and puts what that did on the other. So a redo is the inverse of an undo and
   * gives the state from before it, whatever a filter, an interceptor or another participant had to do with it.
   */
  private move(from: Stack, to: Stack, label: string): boolean {
    const { transactions, nodes, edges } = this.runtime;
    const top = [...(from().at(-1) ?? []), ...(this.selected ? [this.selected] : [])];
    if (from().length === 0 || top.some((part) => changesOf(part).some(({ id }) => transactions.isLive(id)))) {
      return false;
    }
    // The start of a transaction lets in what the application has written to its arrays and not rendered yet.
    transactions.transact(() => undefined);

    // A live one, because it tells what it has done, and is never a part of the transaction of whoever asks.
    const live = transactions.begin({ origin: 'history', label });
    const rest = [...from()];
    let selected = this.selected;
    let refused = false;
    let effective = false;
    try {
      // A step of which others have left nothing is no answer to a key press, so the one before it is next.
      while (!effective && !refused && rest.length > 0) {
        const step = [...(rest.pop() ?? []), ...(selected ? [selected] : [])];
        selected = undefined;
        const applied: Transaction[] = [];
        for (const part of step.reverse()) {
          const changes = ownPart(part, nodes, edges);
          if (isEmpty(changes)) continue;
          const done = live.update(changes);
          if (done) applied.push(done);
          else refused = true;
          effective ||= done !== undefined && isVisible(done);
        }
        live.update(orphans(applied, nodes, edges));
      }
    } catch (error) {
      live.rollback();
      throw error;
    }
    if (!effective) {
      live.rollback();
      // An interceptor or a handler of the application has said no: the step stays for later.
      if (!refused) from.set([]);
      return false;
    }
    const result = live.commit();
    from.set(rest);
    this.selected = undefined;
    this.last = undefined;
    if (!result) return this.move(from, to, label);
    to.update((steps) => [...steps, [result]]);
    return true;
  }
}
