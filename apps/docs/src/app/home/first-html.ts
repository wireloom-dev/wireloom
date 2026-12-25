import { DOCUMENT } from '@angular/common';
import { Component, inject, signal } from '@angular/core';

interface Proof {
  kilobytes: number;
  nodes: number;
  threads: number;
  excerpt: string;
}

/** Fetches this very page as text and counts the loom in it, so that nobody has to believe the claim beside it. */
@Component({
  selector: 'app-first-html',
  template: `
    <button type="button" class="action" (click)="fetchPage()">Fetch this page as plain text</button>
    <div aria-live="polite">
      @if (proof(); as proof) {
        <p>
          {{ proof.nodes }} nodes of the loom and {{ proof.threads }} threads with their paths, in
          {{ proof.kilobytes }} kB of HTML. No script has run on it.
        </p>
        <pre tabindex="0"><code>{{ proof.excerpt }}</code></pre>
      } @else if (failed()) {
        <p>The page could not be fetched. Your browser’s “View page source” shows the same.</p>
      }
    </div>
  `,
})
export class FirstHtml {
  private readonly document = inject(DOCUMENT);
  protected readonly proof = signal<Proof | undefined>(undefined);
  protected readonly failed = signal(false);

  protected async fetchPage(): Promise<void> {
    try {
      const html = await (await fetch(this.document.baseURI)).text();
      const threads = [...html.matchAll(/<path[^>]*class="thread-yarn"[^>]*>/g)].map(([tag]) => tag);
      this.proof.set({
        kilobytes: Math.round(html.length / 1000),
        nodes: html.match(/<app-(?:bobbin|draft|cloth)-node/g)?.length ?? 0,
        threads: threads.length,
        excerpt: threads.map((tag) => tag.replaceAll(/ _ng\S+/g, '')).join('\n'),
      });
    } catch {
      this.failed.set(true);
    }
  }
}
