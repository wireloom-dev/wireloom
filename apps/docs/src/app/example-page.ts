import { NgComponentOutlet } from '@angular/common';
import { Component, computed, effect, inject, input, type Type } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { Code } from './code';
import type { Page } from './content';
import { GALLERY } from './examples.generated';
import { SiteFooter } from './shell/site-footer';
import { SiteHeader } from './shell/site-header';
import { dyeOf } from './swatch';

/** One example across the whole page, with its source. */
@Component({
  selector: 'app-example-page',
  imports: [Code, NgComponentOutlet, SiteFooter, SiteHeader],
  template: `
    <app-site-header area="examples" [here]="'examples/' + entry().name" />
    <main id="content" [style.--lit]="dye()">
      <div class="head">
        <h1>{{ entry().title }}</h1>
        <p>
          {{ entry().line }} <a [href]="'guides/' + entry().guide">Read the guide</a>
        </p>
        <nav aria-label="Examples">
          <a [href]="'examples/' + before().name" [title]="before().title">Previous</a>
          <a [href]="'examples/' + after().name" [title]="after().title">Next</a>
        </nav>
      </div>
      <div class="example"><ng-container [ngComponentOutlet]="content().examples[entry().name] ?? null" /></div>
      @if (content().page.source; as source) {
        <h2>Source</h2>
        <p class="file">{{ source.file }}</p>
        <app-code [text]="source.text" />
      }
    </main>
    <app-site-footer />
  `,
})
export class ExamplePage {
  /** Bound by the router from the resolver of the route. */
  readonly content = input.required<{ page: Page; examples: Record<string, Type<unknown>> }>();

  private readonly index = computed(() => GALLERY.findIndex(({ name }) => name === this.content().page.example));
  protected readonly entry = computed(() => at(this.index()));
  protected readonly dye = computed(() => dyeOf(Math.max(0, this.index())));
  protected readonly before = computed(() => at(this.index() - 1));
  protected readonly after = computed(() => at(this.index() + 1));

  constructor() {
    const document = inject(Title);
    effect(() => {
      document.setTitle(`${this.entry().title} - Wireloom`);
    });
  }
}

/** The entry at a place, counted on around the ends of the list. */
function at(index: number): (typeof GALLERY)[number] {
  const entry = GALLERY[(index + GALLERY.length) % GALLERY.length];
  if (!entry) throw new Error('The gallery is empty.');
  return entry;
}
