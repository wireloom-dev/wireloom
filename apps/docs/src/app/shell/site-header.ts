import { Component, inject, input } from '@angular/core';
import { Search } from './search';
import { SiteTheme } from './theme';
import { VersionPicker } from './version-picker';

/** The bar at the top of every page. */
@Component({
  selector: 'app-site-header',
  imports: [Search, VersionPicker],
  host: { role: 'banner' },
  template: `
    <a class="skip" [href]="here() + '#content'">Skip to the content</a>
    <a class="brand" href="./">
      <svg viewBox="0 0 30 30" aria-hidden="true">
        <path class="a" d="M7 1v11M7 18v11M15 1v3M15 10v10M15 26v3M23 1v11M23 18v11" />
        <path class="b" d="M1 7h3M10 7h10M26 7h3M1 15h11M18 15h11M1 23h3M10 23h10M26 23h3" />
      </svg>
      Wireloom
    </a>
    <app-version-picker />
    <nav aria-label="Site">
      <a href="guides/getting-started" [attr.aria-current]="area() === 'guides' ? 'true' : null">Guides</a>
      <a href="examples" [attr.aria-current]="area() === 'examples' ? 'true' : null">Examples</a>
      <a href="reference/core" [attr.aria-current]="area() === 'reference' ? 'true' : null">API</a>
    </nav>
    <app-search />
    <button type="button" class="theme" (click)="theme.toggle()">
      <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 2a8 8 0 1 0 0 16z" /><circle cx="10" cy="10" r="8" /></svg>
      <span class="hidden">{{ theme.theme() === 'dark' ? 'Use light colors' : 'Use dark colors' }}</span>
    </button>
  `,
})
export class SiteHeader {
  readonly area = input<'guides' | 'examples' | 'reference'>();
  /** The address of this page from the base of the site: a bare `#content` would lead to the home page. */
  readonly here = input('');
  protected readonly theme = inject(SiteTheme);
}
