import { Component, ViewEncapsulation, signal } from '@angular/core';
import { Panel, Wireloom, type Edge, type Node } from '@wireloom/core';
import { Background } from '@wireloom/core/background';
import { Devtools, provideDevtools } from '@wireloom/devtools';
import { WlHistory } from '@wireloom/plugins/history';

/**
 * The developer tools inside a flow. Move a node and look at the log, or press the locked one and ask the tab "Input"
 * why it does not move. The page is a production build, so it asks for the tools with `provideDevtools()`.
 */
@Component({
  selector: 'app-flow-devtools',
  imports: [Background, Devtools, Panel, WlHistory, Wireloom],
  providers: [provideDevtools()],
  template: `
    <wire-loom wlHistory [(nodes)]="nodes" [(edges)]="edges">
      <wl-background />
      <wl-panel position="top-right"><wl-devtools [(open)]="open" /></wl-panel>
    </wire-loom>
  `,
  encapsulation: ViewEncapsulation.None,
})
export default class FlowDevtools {
  protected readonly open = signal(true);
  protected readonly nodes = signal<Node[]>([
    { id: 'order', type: 'input', data: { label: 'Order' }, position: { x: 40, y: 40 } },
    { id: 'check', data: { label: 'Check', retries: 3 }, position: { x: 40, y: 160 } },
    { id: 'locked', type: 'output', data: { label: 'Locked' }, position: { x: 40, y: 280 }, draggable: false },
  ]);
  protected readonly edges = signal<Edge[]>([
    { id: 'order-check', source: 'order', target: 'check' },
    { id: 'check-locked', source: 'check', target: 'locked' },
  ]);
}
