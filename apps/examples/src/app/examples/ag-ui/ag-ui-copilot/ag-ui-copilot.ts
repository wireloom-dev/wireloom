import { Component, inject, signal } from '@angular/core';
import { Panel, Wireloom, provideWireloom, type Edge, type Node } from '@wireloom/core';
import { WlHistory } from '@wireloom/plugins/history';
import { withAgentTools } from '@wireloom/primitives/agent-tools';
import { AskUser, Questions } from '../../agents/ask-user';
import { CopilotPanel } from './copilot-panel';

/**
 * A copilot of your own that edits the diagram through its tools, over AG-UI. Before it deletes something you are
 * asked, and `Ctrl+Z` takes back what it did, one tool call at a time.
 */
@Component({
  selector: 'app-ag-ui-copilot',
  imports: [AskUser, CopilotPanel, Panel, WlHistory, Wireloom],
  providers: [Questions, provideWireloom(withAgentTools({ confirm: (call) => inject(Questions).ask(call) }))],
  template: `
    <wire-loom wlHistory [(nodes)]="nodes" [(edges)]="edges" fitView [fitViewOptions]="{ maxZoom: 1 }">
      <wl-panel position="top-left"><app-copilot-panel /></wl-panel>
    </wire-loom>
    <app-ask-user />
  `,
})
export default class AgUiCopilot {
  protected readonly nodes = signal<Node[]>([
    { id: 'write', data: { label: 'Write' }, position: { x: 0, y: 0 } },
    { id: 'release', data: { label: 'Release' }, position: { x: 0, y: 200 } },
    { id: 'draft-1', data: { label: 'Draft 1' }, position: { x: 200, y: 0 } },
    { id: 'draft-2', data: { label: 'Draft 2' }, position: { x: 200, y: 50 } },
  ]);
  protected readonly edges = signal<Edge[]>([{ id: 'write-release', source: 'write', target: 'release' }]);
}
