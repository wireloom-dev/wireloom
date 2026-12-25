// The layout of the guides and the reference. Its links are ordinary links: every page is a prerendered document
// of its own, which the browser loads and Angular hydrates.
import { Component, computed, effect, inject, input, type Type } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { Blocks } from './blocks';
import type { Page } from './content';
import { InlineText } from './inline';
import { Reference } from './reference';
import { SiteFooter } from './shell/site-footer';
import { SiteHeader } from './shell/site-header';

@Component({
  selector: 'app-page',
  imports: [Blocks, InlineText, Reference, SiteFooter, SiteHeader],
  template: `
    <app-site-header [area]="page().entry ? 'reference' : 'guides'" [here]="here()" />
    <div class="layout">
      <details class="contents" open>
        <summary>All pages</summary>
        <nav aria-label="Documentation">
          @for (section of page().nav; track section.title) {
            <h2>{{ section.title }}</h2>
            <ul>
              @for (link of section.pages; track link.slug) {
                <li>
                  <a [href]="'guides/' + link.slug" [attr.aria-current]="link.title === title() ? 'page' : null">{{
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
                <a [href]="'reference/' + entry.id" [attr.aria-current]="entry.specifier === title() ? 'page' : null">{{
                  entry.specifier
                }}</a>
              </li>
            }
          </ul>
        </nav>
      </details>
      <main id="content">
        @if (page().guide; as guide) {
          <app-blocks [blocks]="guide.blocks" [examples]="content().examples" [here]="here()" />
          <nav class="turn" aria-label="Neighboring pages">
            @if (neighbors().before; as link) {
              <a rel="prev" [href]="'guides/' + link.slug"><small>Before this</small> {{ link.title }}</a>
            }
            @if (neighbors().after; as link) {
              <a rel="next" [href]="'guides/' + link.slug"><small>Read next</small> {{ link.title }}</a>
            }
          </nav>
        } @else if (page().entry; as entry) {
          <app-reference [entry]="entry" />
        }
      </main>
      @if (headings().length > 1) {
        <nav class="on-page" aria-label="On this page">
          <h2>On this page</h2>
          <ul>
            @for (heading of headings(); track heading.id) {
              <li>
                <a [href]="here() + '#' + heading.id"><app-inline [parts]="heading.text" /></a>
              </li>
            }
          </ul>
        </nav>
      }
    </div>
    <app-site-footer />
  `,
})
export class PageView {
  /** Bound by the router from the resolver of the route. */
  readonly content = input.required<{ page: Page; examples: Record<string, Type<unknown>> }>();

  protected readonly page = computed(() => this.content().page);
  protected readonly title = computed(() => this.page().guide?.title ?? this.page().entry?.specifier);
  protected readonly here = computed(() => this.page().path);
  protected readonly headings = computed(() =>
    (this.page().guide?.blocks ?? []).flatMap((block) => (block.kind === 'heading' && block.level === 2 ? [block] : [])),
  );
  protected readonly neighbors = computed(() => {
    const pages = this.page().nav.flatMap((section) => section.pages);
    const at = pages.findIndex((page) => page.title === this.title());
    return { before: pages[at - 1], after: pages[at + 1] };
  });

  constructor() {
    const document = inject(Title);
    effect(() => {
      const title = this.title();
      document.setTitle(title ? `${title} - Wireloom` : 'Wireloom documentation');
    });
  }
}
