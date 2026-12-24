// The one layout of the site. Its links are ordinary links: every page is a prerendered document of its own,
// which the browser loads and Angular hydrates.
import { Component, computed, effect, inject, input, type Type } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { Blocks } from './blocks';
import type { Page } from './content';
import { Reference } from './reference';

@Component({
  selector: 'app-page',
  imports: [Blocks, Reference],
  template: `
    <header><a href="/">Wireloom documentation</a></header>
    <div class="layout">
      <nav aria-label="Documentation">
        @for (section of page().nav; track section.title) {
          <h2>{{ section.title }}</h2>
          <ul>
            @for (link of section.pages; track link.slug) {
              <li>
                <a [href]="'/guides/' + link.slug" [attr.aria-current]="link.title === title() ? 'page' : null">{{
                  link.title
                }}</a>
              </li>
            }
          </ul>
        }
        <h2>API reference</h2>
        <ul>
          @for (entry of page().entries; track entry.id) {
            <li>
              <a [href]="'/reference/' + entry.id" [attr.aria-current]="entry.specifier === title() ? 'page' : null">{{
                entry.specifier
              }}</a>
            </li>
          }
        </ul>
      </nav>
      <main>
        @if (page().guide; as guide) {
          <app-blocks [blocks]="guide.blocks" [examples]="content().examples" />
        } @else if (page().entry; as entry) {
          <app-reference [entry]="entry" />
        } @else {
          <h1>Wireloom</h1>
          <p>A node-based editor library for Angular: zoneless, signals only, with server rendering.</p>
          <p>
            Start with <a href="/guides/getting-started">Getting started</a>, or pick a page from the list. The API
            reference is written from the documentation in the code.
          </p>
        }
      </main>
    </div>
  `,
})
export class PageView {
  /** Bound by the router from the resolver of the route. */
  readonly content = input.required<{ page: Page; examples: Record<string, Type<unknown>> }>();

  protected readonly page = computed(() => this.content().page);
  protected readonly title = computed(() => this.page().guide?.title ?? this.page().entry?.specifier);

  constructor() {
    const document = inject(Title);
    effect(() => {
      const title = this.title();
      document.setTitle(title ? `${title} - Wireloom` : 'Wireloom documentation');
    });
  }
}
