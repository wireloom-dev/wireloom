import { Injectable, signal } from '@angular/core';

/** What the handles have told. Provided by the page, injected by the handles inside its nodes. */
@Injectable()
export class ConnectionLog {
  readonly last = signal('');
}
