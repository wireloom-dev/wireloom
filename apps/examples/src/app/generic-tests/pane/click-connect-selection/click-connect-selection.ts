import { Component } from '@angular/core';
import { Wireloom } from '@wireloom/core';
import { ClickConnectPage } from '../click-connect-page';

@Component({
  selector: 'app-pane-click-connect-selection',
  imports: [Wireloom],
  template: `
    <wire-loom
      id="1"
      [(nodes)]="nodes"
      [(edges)]="edges"
      edgesReconnectable
      (reconnect)="reconnect($event)"
      fitView
      [panOnDrag]="false"
      selectionOnDrag
      (paneClick)="log('pane-click')"
      (clickConnectStart)="log('click-connect-start')"
      (clickConnectEnd)="logEnd($event)"
    />
  `,
})
export default class PaneClickConnectSelection extends ClickConnectPage {}
