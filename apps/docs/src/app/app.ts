import { DOCUMENT } from '@angular/common';
import { Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';

const withoutSlash = (path: string): string => path.replace(/\/$/, '');

@Component({
  selector: 'app-root',
  imports: [RouterOutlet],
  template: '<router-outlet />',
  host: { '(click)': 'stay($event)' },
})
export class App {
  private readonly document = inject(DOCUMENT);

  /**
   * A static host adds a slash to the address of a page, and a link to a heading of the same page does not have it:
   * the browser would load the page again. This goes to the heading instead.
   */
  protected stay(event: MouseEvent): void {
    const link = event.target instanceof Element ? event.target.closest('a') : null;
    const { location } = this.document;
    if (!link?.hash || link.origin !== location.origin || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (withoutSlash(link.pathname) !== withoutSlash(location.pathname)) return;
    event.preventDefault();
    location.hash = link.hash;
  }
}
