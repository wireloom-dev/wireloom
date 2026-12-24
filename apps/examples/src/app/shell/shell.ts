import { Component, ViewEncapsulation, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterOutlet } from '@angular/router';
import { filter, map } from 'rxjs';
import { PAGES, titleOf } from './pages';

/** The frame of the examples: a header to choose one, and the example in the rest of the window. */
@Component({
  selector: 'app-shell',
  imports: [RouterLink, RouterOutlet],
  template: `
    <header>
      <a routerLink="/examples">Wireloom examples</a>
      <select aria-label="Select an example" (change)="open(choice.value)" #choice>
        <option value="" [selected]="current() === ''">Overview</option>
        @for (group of groups; track group.name) {
          <optgroup [label]="group.title">
            @for (page of group.pages; track page.name) {
              <option [value]="page.name" [selected]="current() === page.name">{{ page.title }}</option>
            }
          </optgroup>
        }
      </select>
    </header>
    <div class="app-page"><router-outlet /></div>
  `,
  styles: `
    app-shell {
      display: flex;
      flex-direction: column;
      height: 100vh;
      font-family: system-ui, sans-serif;
    }
    app-shell > header {
      display: flex;
      gap: 16px;
      align-items: center;
      padding: 8px 16px;
      border-bottom: 1px solid #ddd;
    }
    .app-page {
      flex: 1;
      min-height: 0;
    }
    /* An example fills the page without saying so. */
    .app-page > router-outlet + * {
      display: block;
      height: 100%;
    }
  `,
  encapsulation: ViewEncapsulation.None,
})
export class Shell {
  private readonly router = inject(Router);

  private readonly examples = inject(PAGES).examples;
  protected readonly groups = [...new Set(this.examples.map(({ group }) => group))].map((name) => ({
    name,
    title: titleOf(name),
    pages: this.examples
      .filter(({ group }) => group === name)
      .map((page) => ({ name: page.name, title: titleOf(page.name) })),
  }));

  private readonly url = toSignal(
    this.router.events.pipe(
      filter((event) => event instanceof NavigationEnd),
      map((event) => event.urlAfterRedirects),
    ),
    { initialValue: this.router.url },
  );
  /** The name of the example on the page, empty on the overview. */
  protected readonly current = computed(() => /^\/examples\/([^/?#]+)/.exec(this.url())?.[1] ?? '');

  protected open(name: string): void {
    void this.router.navigate(name ? ['/examples', name] : ['/examples']);
  }
}
