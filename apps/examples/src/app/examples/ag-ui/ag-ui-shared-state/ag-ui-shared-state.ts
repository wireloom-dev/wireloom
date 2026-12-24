import { Component, signal } from '@angular/core';
import { Panel, Wireloom, provideWireloom, type Edge, type Node } from '@wireloom/core';
import { WlHistory } from '@wireloom/plugins/history';
import { withAgentTools } from '@wireloom/primitives/agent-tools';
import { DrawingPanel } from './drawing-panel';

/**
 * An agent draws a diagram as shared state: a snapshot first, then a JSON Patch for each part. A patch that does not
 * fit changes nothing, and the page says why. You can move the nodes while the agent draws, and `Ctrl+Z` takes back one
 * patch at a time.
 */
@Component({
  selector: 'app-ag-ui-shared-state',
  imports: [DrawingPanel, Panel, WlHistory, Wireloom],
  providers: [
    provideWireloom(
      withAgentTools({
        expose: ['graph.getNodes', 'graph.getEdges', 'graph.patch'],
        // The diagram is the agent's own, so it may empty it. Ask the user where it is not.
        confirm: () => true,
      }),
    ),
  ],
  template: `
    <wire-loom wlHistory [(nodes)]="nodes" [(edges)]="edges" [defaultViewport]="{ x: 320, y: 40, zoom: 1 }">
      <wl-panel position="top-left"><app-drawing-panel /></wl-panel>
    </wire-loom>
  `,
})
export default class AgUiSharedState {
  protected readonly nodes = signal<Node[]>([
    { id: 'old', data: { label: 'The old diagram' }, position: { x: 0, y: 0 } },
  ]);
  protected readonly edges = signal<Edge[]>([]);
}
