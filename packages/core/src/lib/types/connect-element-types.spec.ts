// What the kit tells an agent about the types it can draw.
import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { edgePaths } from '@wireloom/kernel';
import { provideExtension, provideWireloom, EDGE_PATHS, type FlowTools } from '@wireloom/primitives';
import { injectFlowTools, withAgentTools } from '@wireloom/primitives/agent-tools';
import { Wireloom } from '../flow/wireloom';
import { WlNodeType } from '../nodes/wl-node-type';
import { provideNodeTypes } from './type-registry';

@Component({ selector: 'app-any', template: 'any' })
class Any {}

let tools: FlowTools;
@Component({ selector: 'app-agent', template: '' })
class Agent {
  constructor() {
    tools = injectFlowTools();
  }
}

@Component({
  imports: [Wireloom, WlNodeType, Agent],
  providers: [
    provideNodeTypes({ sticker: Any }),
    provideExtension(EDGE_PATHS, () => ({ wavy: edgePaths.straight })),
    provideWireloom(withAgentTools()),
  ],
  template: `
    <wire-loom [nodes]="[]" [edges]="[]" [nodeTypes]="nodeTypes()" [edgeTypes]="edgeTypes">
      @if (hasNote()) {
        <ng-template wlNodeType="note">note</ng-template>
      }
      <app-agent />
    </wire-loom>
  `,
})
class Page {
  readonly nodeTypes = signal<Record<string, typeof Any>>({ task: Any, group: Any });
  readonly edgeTypes = { button: Any };
  readonly hasNote = signal(true);
}

const namesOf = async () => {
  const answer = await tools.call('graph_getTypes', {});
  if (!answer.ok) throw new Error(answer.error.message);
  const { nodes, edges } = answer.result as Record<'nodes' | 'edges', { type: string; description?: string }[]>;
  return { nodes, names: nodes.map(({ type }) => type).sort(), edges: edges.map(({ type }) => type).sort() };
};

describe('the types an agent hears of', () => {
  it('are the ones of the kit, the inputs, the providers and the templates, as they are now', async () => {
    const page = TestBed.createComponent(Page);
    await page.whenStable();
    const { nodes, names, edges } = await namesOf();
    expect(names).toEqual(['default', 'group', 'input', 'note', 'output', 'sticker', 'task']);
    expect(edges).toEqual(['button', 'default', 'simplebezier', 'smoothstep', 'step', 'straight', 'wavy']);
    // The application draws this one itself, so what the kit says about its own would be wrong.
    expect(nodes.find(({ type }) => type === 'group')).toEqual({ type: 'group' });
    expect(nodes.find(({ type }) => type === 'input')?.description).toContain('data.label');

    page.componentInstance.nodeTypes.set({});
    page.componentInstance.hasNote.set(false);
    await page.whenStable();
    expect((await namesOf()).names).toEqual(['default', 'group', 'input', 'output', 'sticker']);
  });
});
