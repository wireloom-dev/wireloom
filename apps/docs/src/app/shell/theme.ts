import { DOCUMENT } from '@angular/common';
import { Injectable, afterNextRender, inject, signal } from '@angular/core';

export type Theme = 'light' | 'dark';

/** Light or dark: what the reader chose, and dark until then. index.html sets it before the first paint. */
@Injectable({ providedIn: 'root' })
export class SiteTheme {
  private readonly document = inject(DOCUMENT);
  readonly theme = signal<Theme>('dark');

  constructor() {
    afterNextRender(() => {
      this.theme.set(this.document.documentElement.dataset['theme'] === 'light' ? 'light' : 'dark');
    });
  }

  toggle(): void {
    const next = this.theme() === 'dark' ? 'light' : 'dark';
    this.theme.set(next);
    this.document.documentElement.dataset['theme'] = next;
    this.document.defaultView?.localStorage.setItem('wireloom-theme', next);
  }
}
