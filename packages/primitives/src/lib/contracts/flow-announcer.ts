import type { Signal } from '@angular/core';
import type { FlowMessages } from '../types';

/**
 * What the flow says to assistive technology, and the texts it uses as labels.
 *
 * - **Invariant.** Every text of the library comes from `messages`: the option `ariaLabelConfig`,
 *   then `withMessages()`, then English, key by key.
 * - **Updates.** `message` changes with each announcement; the same text twice is announced twice.
 * - **Server.** There are no announcements. The labels are in the HTML.
 */
export abstract class FlowAnnouncer {
  /** The texts in force. */
  abstract readonly messages: Signal<FlowMessages>;
  /** The latest announcement, for the live region. */
  abstract readonly message: Signal<string>;

  /**
   * Says something.
   *
   * @param text - the text, already translated
   */
  abstract announce(text: string): void;
}
