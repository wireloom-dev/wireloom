import { Component, ViewEncapsulation, inject, viewChild, type TemplateRef } from '@angular/core';
import { Background } from '@wireloom/core/background';
import { Controls } from '@wireloom/core/controls';
import { MiniMap } from '@wireloom/core/minimap';
import { ADDED_PART, FLOW_SETTINGS } from './settings-of';

/** The background, the minimap and the controls that an agent has added. Their inputs are set like those of any other. */
@Component({
  selector: 'wl-kit-added-parts',
  imports: [Background, Controls, MiniMap],
  template: `
    <ng-template #parts>
      @for (key of added(); track key) {
        @switch (key) {
          @case ('minimap') {
            <wl-minimap />
          }
          @case ('controls') {
            <wl-controls />
          }
          @default {
            <wl-background [id]="idOf(key)" />
          }
        }
      }
    </ng-template>
  `,
  encapsulation: ViewEncapsulation.None,
  providers: [{ provide: ADDED_PART, useValue: true }],
})
export class AddedParts {
  protected readonly added = inject(FLOW_SETTINGS).added;
  /** What is shown in the flow. */
  readonly template = viewChild.required<TemplateRef<unknown>>('parts');

  /** The id of a background from its key. */
  protected idOf(key: string): string {
    return key.slice(key.indexOf(':') + 1);
  }
}
