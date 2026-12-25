import { Component, inject } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { GALLERY } from './examples.generated';
import { SiteFooter } from './shell/site-footer';
import { SiteHeader } from './shell/site-header';
import { Swatch, dyeOf } from './swatch';

/** The list of the examples that have a page of their own. */
@Component({
  selector: 'app-gallery',
  imports: [SiteFooter, SiteHeader, Swatch],
  template: `
    <app-site-header area="examples" here="examples" />
    <main id="content">
      <h1>Examples</h1>
      <p class="lead">Each one runs in its page, with its source below it.</p>
      @for (group of groups; track group.title) {
        <section>
          <h2>{{ group.title }}</h2>
          <ul>
            @for (example of group.examples; track example.name) {
              <li [style.--lit]="dye(example.at)">
                <app-swatch [index]="example.at" [scale]="1.25" />
                <a [href]="'examples/' + example.name">{{ example.title }}</a>
                <p>{{ example.line }}</p>
              </li>
            }
          </ul>
        </section>
      }
    </main>
    <app-site-footer />
  `,
})
export class Gallery {
  protected readonly groups = [...new Set(GALLERY.map(({ group }) => group))].map((title) => ({
    title,
    examples: GALLERY.map((example, at) => ({ ...example, at })).filter(({ group }) => group === title),
  }));
  protected readonly dye = dyeOf;

  constructor() {
    inject(Title).setTitle('Examples - Wireloom');
  }
}
