import { A2uiRendererService, SurfaceComponent } from '@a2ui/angular';
import { Component, inject, signal } from '@angular/core';
import { actions } from './actions';
import { MESSAGES, SURFACE_ID } from './messages';

@Component({
  selector: 'spike-a2ui-page',
  imports: [SurfaceComponent],
  template: `
    <a2ui-surface [surfaceId]="surfaceId" />
    <output data-testid="actions">{{ sent() }}</output>
  `,
})
export class A2uiPage {
  protected readonly surfaceId = SURFACE_ID;
  protected readonly sent = signal('');

  constructor() {
    actions.listener = (action) => this.sent.set(JSON.stringify(action));
    inject(A2uiRendererService).processMessages(MESSAGES);
  }
}
