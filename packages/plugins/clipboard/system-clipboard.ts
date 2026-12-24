import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import { Injectable, PLATFORM_ID, inject } from '@angular/core';

/**
 * The clipboard of the browser. It is missing on the server, on a page without HTTPS and in some frames, and it may
 * refuse: the user or the browser decides about each access. None of that is an error here.
 */
@Injectable({ providedIn: 'root' })
export class SystemClipboard {
  private readonly clipboard: Partial<Clipboard> | undefined = isPlatformBrowser(inject(PLATFORM_ID))
    ? inject(DOCUMENT).defaultView?.navigator.clipboard
    : undefined;

  /** Whether a text can be read, if the user allows it. */
  readonly canRead = typeof this.clipboard?.readText === 'function';

  /**
   * Writes a text. Call it in the handler of the key or the click, which is what gives the permission.
   *
   * @returns whether it is there now
   */
  async write(text: string): Promise<boolean> {
    if (typeof this.clipboard?.writeText !== 'function') return false;
    try {
      await this.clipboard.writeText(text);
      return true;
    } catch {
      return false;
    }
  }

  /** Reads the text, `undefined` when there is none or the access is refused. */
  async read(): Promise<string | undefined> {
    try {
      return await this.clipboard?.readText?.();
    } catch {
      return undefined;
    }
  }
}
