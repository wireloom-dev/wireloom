import { Component, ViewEncapsulation, computed, input, model } from '@angular/core';
import type { FrameMeter } from './frame-meter';
import { look } from './look';

/**
 * The time between frames, and how much is written.
 *
 * @internal
 */
@Component({
  selector: 'wl-devtools-performance',
  encapsulation: ViewEncapsulation.None,
  template: `
    <div [style]="look.bar">
      <label><input type="checkbox" [checked]="overlay()" (change)="toggle()" /> Show over the flow</label>
      <button type="button" [style]="look.button" (click)="meter().reset()">Reset</button>
    </div>
    <table [style]="look.table" aria-label="Performance">
      <tbody>
        @for (row of rows(); track row[0]) {
          <tr>
            <th scope="row" [style]="look.head">{{ row[0] }}</th>
            <td [style]="look.cell">{{ row[1] }}</td>
          </tr>
        }
      </tbody>
    </table>
    <p [style]="look.muted">Written most often</p>
    <ol [style]="look.list" aria-label="Written most often">
      @for (one of meter().numbers().busiest; track one.name) {
        <li [style]="look.item">{{ one.name }}: {{ one.times }}</li>
      } @empty {
        <li [style]="look.muted">Nothing was written yet.</li>
      }
    </ol>
  `,
})
export class PerformanceTab {
  readonly meter = input.required<FrameMeter>();
  /** Whether the numbers are shown over the flow too. */
  readonly overlay = model.required<boolean>();

  protected readonly look = look;
  protected readonly rows = computed((): readonly (readonly [string, string])[] => {
    const { rate, average, longest, slow, steps, last } = this.meter().numbers();
    return [
      ['Frames in a second', String(rate)],
      ['Time of a frame', `${average.toFixed(1)} ms, at most ${longest.toFixed(1)} ms`],
      ['Frames of more than 50 ms', String(slow)],
      ['Transactions and their frames', String(steps)],
      ['Nodes written in the last one', String(last.nodes)],
      ['Edges written in the last one', String(last.edges)],
    ];
  });

  protected toggle(): void {
    this.overlay.update((shown) => !shown);
  }
}
