import { Component } from '@angular/core';
import { Wireloom } from '@wireloom/core';
import { ClickConnectPage } from '../click-connect-page';

@Component({
  selector: 'app-pane-click-connect',
  imports: [Wireloom],
  template: `
    <wire-loom
      id="1"
      [(nodes)]="nodes"
      [(edges)]="edges"
      edgesReconnectable
      (reconnect)="reconnect($event)"
      fitView
      (paneClick)="log('pane-click')"
      (clickConnectStart)="log('click-connect-start')"
      (clickConnectEnd)="logEnd($event)"
    />
  `,
})
export default class PaneClickConnect extends ClickConnectPage {}
