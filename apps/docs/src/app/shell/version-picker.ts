import { DOCUMENT } from '@angular/common';
import { Component, afterNextRender, inject, signal } from '@angular/core';
import { VERSION } from '../examples.generated';

interface Version {
  version: string;
  /** Where its site is, from the base of the newest one: nothing, or `v1.0/`. */
  path: string;
}

/**
 * Goes to the documentation of another version. The list comes from the newest site, so that an older one also shows
 * the versions that came after it.
 */
@Component({
  selector: 'app-version-picker',
  template: `
    <select aria-label="Version of Wireloom" (change)="open($event)">
      @for (entry of versions(); track entry.version) {
        <option [value]="entry.version" [selected]="entry.version === current">{{ entry.version }}</option>
      }
    </select>
  `,
})
export class VersionPicker {
  private readonly document = inject(DOCUMENT);
  protected readonly current = VERSION;
  protected readonly versions = signal<Version[]>([{ version: VERSION, path: '' }]);

  constructor() {
    afterNextRender(() => {
      void this.load();
    });
  }

  private async load(): Promise<void> {
    try {
      const answer = await fetch(`${this.newest()}versions.json`);
      if (answer.ok) this.versions.set((await answer.json()) as Version[]);
    } catch {
      // Without the list the picker says which version this is.
    }
  }

  /** The base of the newest site. */
  private newest(): string {
    return this.document.baseURI.replace(/v\d+\.\d+\/$/, '');
  }

  /** The same page of the other version, or its first page when it does not have this one. */
  protected async open(event: Event): Promise<void> {
    const select = event.target as HTMLSelectElement;
    const chosen = this.versions().find((entry) => entry.version === select.value);
    // Whoever comes back to this page finds the version of this page.
    select.value = VERSION;
    if (!chosen) return;
    const { location, baseURI } = this.document;
    const site = this.newest() + chosen.path;
    const page = site + `${location.origin}${location.pathname}`.slice(baseURI.length);
    const there = await fetch(page, { method: 'HEAD' }).then(
      ({ ok }) => ok,
      () => false,
    );
    location.assign(there ? page : site);
  }
}
