import { Component, inject, signal } from '@angular/core';
import { Panel, Wireloom, provideWireloom, type Edge, type Node } from '@wireloom/core';
import { withAgentTools } from '@wireloom/primitives/agent-tools';
import { withWebMcp } from '@wireloom/primitives/webmcp';
import { AskUser, Questions } from '../ask-user';
import { CleanupButton } from './cleanup-button';

/**
 * An agent cannot delete anything behind your back. `confirm` is asked before every tool that destroys work, and
 * only a yes lets it run. It does not matter which agent calls: the button here, or the one of the browser.
 */
@Component({
  selector: 'app-agent-confirm-delete',
  imports: [AskUser, CleanupButton, Panel, Wireloom],
  providers: [
    Questions,
    provideWireloom(withAgentTools({ confirm: (call) => inject(Questions).ask(call) }), withWebMcp()),
  ],
  template: `
    <wire-loom [(nodes)]="nodes" [(edges)]="edges" fitView [fitViewOptions]="{ maxZoom: 1 }">
      <wl-panel position="top-left"><app-cleanup-button /></wl-panel>
    </wire-loom>
    <app-ask-user />
  `,
})
export default class AgentConfirmDelete {
  protected readonly nodes = signal<Node[]>([
    { id: 'final', data: { label: 'Final' }, position: { x: 0, y: 0 } },
    { id: 'draft-1', data: { label: 'Draft 1' }, position: { x: -100, y: 100 } },
    { id: 'draft-2', data: { label: 'Draft 2' }, position: { x: 100, y: 100 } },
  ]);
  protected readonly edges = signal<Edge[]>([
    { id: 'final-1', source: 'final', target: 'draft-1' },
    { id: 'final-2', source: 'final', target: 'draft-2' },
  ]);
}
