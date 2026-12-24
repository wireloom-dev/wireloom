import { Component } from '@angular/core';
import { injectFlowCommands } from '@wireloom/primitives';

/** A button inside the flow, for example in a panel, that adds a node without the palette. */
@Component({
  selector: 'app-add-review',
  template: `<button type="button" (click)="add()">Add review</button>`,
})
export class AddReview {
  private readonly commands = injectFlowCommands();

  protected add(): void {
    void this.commands.execute('dnd.insert', { type: 'default', data: { label: 'Review' } });
  }
}
