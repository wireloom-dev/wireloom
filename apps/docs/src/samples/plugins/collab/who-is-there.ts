import { Component } from '@angular/core';
import { injectCollab, type CollabParticipant } from '@wireloom/collab';
import { injectFlow } from '@wireloom/core';

/** Put it into the flow, for example in a `<wl-panel>`. */
@Component({
  selector: 'app-who-is-there',
  template: `
    @for (person of collab.participants(); track person.clientId) {
      <button type="button" (click)="follow(person)">{{ person.name || 'Somebody' }}</button>
    }
  `,
})
export class WhoIsThere {
  private readonly flow = injectFlow();
  protected readonly collab = injectCollab();

  /** Shows what this person sees. */
  protected follow({ viewport }: CollabParticipant): void {
    if (viewport) void this.flow.setViewport(viewport, { duration: 300 });
  }
}
