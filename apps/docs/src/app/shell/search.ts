import { DOCUMENT } from '@angular/common';
import { Component, ElementRef, computed, inject, signal, viewChild } from '@angular/core';

interface Entry {
  title: string;
  in: string;
  href: string;
}

/** Finds pages, headings and exports. The list is fetched when the search is first opened. */
@Component({
  selector: 'app-search',
  template: `
    <button type="button" class="search-open" (click)="open()">
      <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M8.5 3a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11zM12.6 12.6 17 17" /></svg>
      <span>Search</span>
    </button>
    <dialog #dialog closedby="any" aria-label="Search the documentation">
      <input
        #field
        type="search"
        aria-label="Search guides and the API"
        placeholder="Search guides and the API"
        autocomplete="off"
        spellcheck="false"
        (input)="query.set(field.value)"
      />
      @if (failed()) {
        <p>The search list did not load. Check your connection and open the search again.</p>
      } @else if (query().trim() !== '' && results().length === 0) {
        <p>Nothing matches “{{ query() }}”. Try the name of a function, or a word such as “theme”.</p>
      }
      <ul>
        @for (result of results(); track result.href + result.title) {
          <li>
            <a [href]="result.href" (click)="dialog.close()"
              >{{ result.title }} <small>{{ result.in }}</small></a
            >
          </li>
        }
      </ul>
    </dialog>
  `,
  host: { '(document:keydown)': 'shortcut($event)', '(keydown)': 'move($event)' },
})
export class Search {
  private readonly document = inject(DOCUMENT);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  private readonly entries = signal<Entry[]>([]);
  protected readonly failed = signal(false);
  protected readonly query = signal('');

  protected readonly results = computed(() => {
    const query = this.query().trim().toLowerCase();
    if (query === '') return [];
    const rank = ({ title }: Entry): number => {
      const at = title.toLowerCase().indexOf(query);
      return at < 0 ? -1 : (at === 0 ? 0 : 100) + title.length;
    };
    return this.entries()
      .map((entry) => ({ ...entry, rank: rank(entry) }))
      .filter((entry) => entry.rank >= 0)
      .sort((a, b) => a.rank - b.rank)
      .slice(0, 12);
  });

  protected open(): void {
    this.dialog().nativeElement.showModal();
    if (this.entries().length === 0) void this.load();
  }

  protected shortcut(event: KeyboardEvent): void {
    if (event.key.toLowerCase() !== 'k' || !(event.ctrlKey || event.metaKey)) return;
    event.preventDefault();
    if (!this.dialog().nativeElement.open) this.open();
  }

  protected move(event: KeyboardEvent): void {
    const by = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (by === undefined || !this.dialog().nativeElement.open) return;
    event.preventDefault();
    const stops = [...this.dialog().nativeElement.querySelectorAll<HTMLElement>('input, a')];
    const at = stops.findIndex((stop) => stop === this.document.activeElement);
    stops[(at + by + stops.length) % stops.length]?.focus();
  }

  private async load(): Promise<void> {
    try {
      const response = await fetch(new URL('search.json', this.document.baseURI));
      if (!response.ok) throw new Error(String(response.status));
      this.entries.set((await response.json()) as Entry[]);
      this.failed.set(false);
    } catch {
      this.failed.set(true);
    }
  }
}
