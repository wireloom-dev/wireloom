import { Component, inject } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { SiteFooter } from './shell/site-footer';
import { SiteHeader } from './shell/site-header';

@Component({
  selector: 'app-not-found',
  imports: [SiteFooter, SiteHeader],
  template: `
    <app-site-header />
    <main id="content">
      <h1>This thread leads nowhere</h1>
      <p>The page was moved, or it never was. The search finds every guide and every export.</p>
      <p class="actions"><a class="action" href="./">To the first page</a></p>
    </main>
    <app-site-footer />
  `,
})
export class NotFound {
  constructor() {
    inject(Title).setTitle('Page not found - Wireloom');
  }
}
