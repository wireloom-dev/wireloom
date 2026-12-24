import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PAGES, titleOf } from './pages';

/** Every page of the application, as links. */
@Component({
  selector: 'app-overview',
  imports: [RouterLink],
  template: `
    <h1>Examples</h1>
    <ul>
      @for (page of pages.examples; track page.name) {
        <li>
          <a [routerLink]="['/examples', page.name]">{{ title(page.name) }}</a>
        </li>
      }
    </ul>
    <h2>Pages of the upstream test suite</h2>
    <ul>
      @for (page of pages.tests; track page) {
        <li>
          <a [routerLink]="['/tests/generic', page.group, page.name]">{{ page.group }}/{{ page.name }}</a>
        </li>
      }
    </ul>
  `,
  styles: ':host { box-sizing: border-box; padding: 0 16px; overflow: auto; }',
})
export class Overview {
  protected readonly pages = inject(PAGES);
  protected readonly title = titleOf;
}
