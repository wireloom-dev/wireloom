import { NgComponentOutlet } from '@angular/common';
import { Component, computed, resource, signal } from '@angular/core';
import { EXAMPLES, GALLERY } from '../examples.generated';
import { Swatch, dyeOf } from '../swatch';

const SHOWN = [
  'agent-studio',
  'light-mixer',
  'mood-board',
  'insert-step',
  'routed-edges',
  'auto-layout',
  'collab-two-clients',
  'shapes-flowchart',
];

/** A book of samples: pick one, and the running example lies beside it. */
@Component({
  selector: 'app-sampler',
  imports: [NgComponentOutlet, Swatch],
  template: `
    <ul class="samples">
      @for (sample of samples; track sample.name) {
        <li [style.--lit]="dye($index)">
          <button type="button" [attr.aria-pressed]="sample.name === name()" (click)="name.set(sample.name)">
            <app-swatch [index]="$index" />
            {{ sample.title }}
          </button>
        </li>
      }
    </ul>
    <div class="stage" [style.--lit]="dye(at())">
      <p class="caption">
        {{ current()?.line }}
        <a [href]="'examples/' + name()">Open with source</a>
      </p>
      <div class="example">
        @if (example.hasValue()) {
          <ng-container [ngComponentOutlet]="example.value()" />
        } @else if (example.error()) {
          <p class="wait">This example did not load. Choose it again, or open its page.</p>
        } @else {
          <p class="wait">Unrolling the sample</p>
        }
      </div>
    </div>
  `,
})
export class Sampler {
  protected readonly samples = SHOWN.flatMap((name) => GALLERY.filter((entry) => entry.name === name));
  protected readonly name = signal('agent-studio');
  protected readonly at = computed(() => this.samples.findIndex((sample) => sample.name === this.name()));
  protected readonly current = computed(() => this.samples[this.at()]);
  protected readonly dye = dyeOf;
  protected readonly example = resource({
    params: () => this.name(),
    loader: async ({ params }) => {
      const load = EXAMPLES[params];
      if (!load) throw new Error(`There is no example "${params}".`);
      return (await load()).default;
    },
  });
}
