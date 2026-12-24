import { Component, input, signal } from '@angular/core';
import { injectOnSelectionChange } from '@wireloom/core';

/** Listens to the selection for as long as it exists. Nothing has to be unsubscribed. */
@Component({
  selector: 'app-selection-logger',
  template: `<output>{{ name() }}: {{ last() }}</output>`,
})
export class SelectionLogger {
  readonly name = input.required<string>();

  protected readonly last = signal('nothing selected yet');

  constructor() {
    injectOnSelectionChange(({ nodes, edges }) => {
      const ids = [...nodes, ...edges].map(({ id }) => id);
      this.last.set(ids.length > 0 ? ids.join(', ') : 'nothing selected');
    });
  }
}
