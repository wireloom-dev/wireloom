import { Component, ViewEncapsulation, computed, input, model, signal } from '@angular/core';
import type { FlowRecorder, LogEntry } from './flow-recorder';
import { formatValue } from './format-value';
import { look } from './look';
import { changesOf, concerns, countsOf, inverseOf } from './transaction-parts';

const several = (count: number, word: string): string => `${String(count)} ${word}${count === 1 ? '' : 's'}`;

/**
 * The transactions, the newest first.
 *
 * @internal
 */
@Component({
  selector: 'wl-devtools-log',
  encapsulation: ViewEncapsulation.None,
  template: `
    <div [style]="look.bar">
      <input
        type="search"
        [style]="look.field"
        aria-label="Only transactions that changed the node or edge with this id"
        placeholder="Id of a node or an edge"
        [value]="element()"
        (input)="filter($event)"
      />
      <button type="button" [style]="look.button" (click)="recorder().clear()">Clear</button>
    </div>
    <ol [style]="look.list" aria-label="Transactions, the newest first">
      @for (entry of entries(); track entry.key) {
        <li [style]="look.item">
          <button
            type="button"
            [style]="entry.key === chosen() ? look.chosenRow : look.row"
            [attr.aria-expanded]="entry.key === chosen()"
            (click)="choose(entry.key)"
          >
            <strong>{{ nameOf(entry) }}</strong> by {{ entry.transaction.meta.origin }}
            <span [style]="look.second">{{ describe(entry) }}</span>
          </button>
          @if (entry.key === chosen()) {
            <strong>{{ entry.state === 'committed' ? 'Changes' : 'Changes of the last frame' }}</strong>
            <pre [style]="look.value">{{ changes(entry) }}</pre>
            <strong>Inverse</strong>
            <pre [style]="look.value">{{ inverse(entry) }}</pre>
          }
        </li>
      } @empty {
        <li [style]="look.muted">Nothing was written since the panel was opened.</li>
      }
    </ol>
  `,
})
export class LogTab {
  readonly recorder = input.required<FlowRecorder>();
  /** The id of the only node or edge to show. */
  readonly element = model.required<string>();

  protected readonly look = look;
  protected readonly chosen = signal<number | null>(null);
  protected readonly entries = computed(() => {
    const id = this.element().trim();
    const entries = this.recorder().entries();
    return id ? entries.filter(({ transaction }) => concerns(transaction, id)) : entries;
  });

  protected filter(event: Event): void {
    this.element.set((event.target as HTMLInputElement).value);
  }

  protected choose(key: number): void {
    this.chosen.update((chosen) => (chosen === key ? null : key));
  }

  protected nameOf({ transaction: { meta } }: LogEntry): string {
    return meta.label ?? meta.gesture ?? 'without a label';
  }

  protected describe({ transaction, state, frames, time, duration }: LogEntry): string {
    const { nodes, edges } = countsOf(transaction);
    return [
      `at ${(time / 1000).toFixed(2)} s`,
      state,
      `${several(nodes, 'node')}, ${several(edges, 'edge')}`,
      ...(frames > 0 ? [`${several(frames, 'frame')} in ${String(Math.round(duration))} ms`] : []),
      ...(transaction.meta.gesture === undefined ? [] : [`gesture ${transaction.meta.gesture}`]),
    ].join(' · ');
  }

  protected changes({ transaction }: LogEntry): string {
    return formatValue(changesOf(transaction, this.element().trim()));
  }

  protected inverse({ transaction, state }: LogEntry): string {
    const inverse = inverseOf(transaction);
    if (inverse) return formatValue(changesOf(inverse, this.element().trim()));
    if (state === 'running') return 'It is known when the transaction is committed.';
    return state === 'proposed'
      ? 'The flow is controlled: the application decides about the changes, and the flow has no inverse.'
      : 'The transaction was taken back.';
  }
}
