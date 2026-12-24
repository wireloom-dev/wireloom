import { Component, ViewEncapsulation, input } from '@angular/core';
import type { FlowRuntime } from '@wireloom/primitives';
import type { FlowRecorder } from './flow-recorder';
import { look } from './look';

/**
 * The gesture that runs, and what became of each press.
 *
 * @internal
 */
@Component({
  selector: 'wl-devtools-input',
  encapsulation: ViewEncapsulation.None,
  template: `
    <p [style]="look.muted">Active gesture</p>
    <p data-wl-devtools-active [style]="look.value">{{ runtime().interaction.active().join(', ') || 'none' }}</p>
    <ol [style]="look.list" aria-label="Presses, the newest first">
      @for (press of recorder().presses(); track press.key) {
        <li [style]="look.item">
          <strong>{{ press.target }}</strong>
          <span [style]="look.muted"> {{ press.pointer }} at {{ (press.time / 1000).toFixed(2) }} s</span>
          @if (press.decisions.length > 0) {
            <table [style]="look.table" [attr.aria-label]="'Decisions about ' + press.target">
              <tbody>
                @for (decision of press.decisions; track $index) {
                  <tr>
                    <th scope="row" [style]="look.head">{{ decision.gesture }}</th>
                    <td [style]="look.cell">{{ decision.what }}</td>
                  </tr>
                }
              </tbody>
            </table>
          } @else {
            <p [style]="look.muted">No decisions. The flow tells them in a development build only.</p>
          }
        </li>
      } @empty {
        <li [style]="look.muted">
          Press on the flow, and see which gesture asked for the pointer, which got it and why.
        </li>
      }
    </ol>
  `,
})
export class InputTab {
  readonly runtime = input.required<FlowRuntime>();
  readonly recorder = input.required<FlowRecorder>();
  protected readonly look = look;
}
