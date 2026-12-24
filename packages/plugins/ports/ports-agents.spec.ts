import { Component, Directive, ViewEncapsulation } from '@angular/core';
import { Wireloom, provideWireloom } from '@wireloom/core';
import { injectFlowTools, withAgentTools } from '@wireloom/primitives/agent-tools';
import { Page, Why, connection, edge, node, open } from './ports-page.test-d';
import { WlPorts } from './public-api';

let tools: ReturnType<typeof injectFlowTools> | undefined;
@Directive({ selector: '[appBridge]' })
class Bridge {
  constructor() {
    tools = injectFlowTools();
  }
}
@Component({
  imports: [Bridge, Why, WlPorts, Wireloom],
  providers: [provideWireloom(withAgentTools({ confirm: () => true }))],
  template: `<wire-loom
    appBridge
    edgesReconnectable
    [wlPorts]="types()"
    [portOf]="portOf()"
    [nodeTypes]="nodeTypes"
    [(nodes)]="nodes"
    [(edges)]="edges"
    ><app-why
  /></wire-loom>`,
  encapsulation: ViewEncapsulation.None,
})
class Served extends Page {}

async function served(prepare?: (page: Served) => void) {
  const t = await open(Served, prepare);
  return {
    ...t,
    call: async (name: string, input: unknown) => {
      const result = await tools?.call(name, input);
      await t.flow.settle();
      return result;
    },
  };
}

describe('an agent', () => {
  it('connects by the same rules, and the user hears nothing of its mistakes', async () => {
    const { call, connected, ports, said, steps } = await served();
    const result = await call('graph_addEdges', { edges: [connection('txt', 'num'), connection('int', 'num')] });
    expect(result).toMatchObject({ ok: true, result: { skipped: [{ id: 'txt>num' }] } });
    expect(connected()).toEqual(['int>num']);
    expect(steps.map(({ meta }) => meta.origin)).toEqual(['agent']);
    const refused = await call('graph_addEdges', { edges: [connection('int2', 'num')] });
    expect(refused).toMatchObject({ ok: false, error: { code: 'rejected' } });
    expect(connected()).toEqual(['int>num']);
    expect(ports().refusal()).toBeNull();
    expect(said()).toBe('');
  });

  it('cannot fill a port beyond its maximum with several edges at once', async () => {
    const { call, connected } = await served();
    const result = await call('graph_addEdges', { edges: [connection('int', 'num'), connection('int2', 'num')] });
    expect(result).toMatchObject({ ok: true, result: { added: [expect.any(String)] } });
    expect(result).toMatchObject({
      result: { skipped: [{ reason: expect.stringContaining('not accept') as string }] },
    });
    expect(connected()).toEqual(['int>num']);
  });

  it('may put an edge in the place of the one it removes in the same step', async () => {
    const { call, connected } = await served(({ edges }) => {
      edges.set([edge('int', 'num')]);
    });
    await call('graph_patch', {
      add: { edges: [{ ...connection('int2', 'num'), id: 'new' }] },
      remove: { edges: ['int-num'] },
    });
    expect(connected()).toEqual(['int2>num']);
  });

  it('is held to the rules of nodes that come in the same step, when portOf knows them', async () => {
    const { call, connected, page } = await served(({ portOf }) => {
      portOf.set((_, { data }) => (data['kind'] ? { type: data['kind'] as string, max: 1 } : undefined));
    });
    await call('graph_patch', {
      add: {
        nodes: [{ id: 'new', data: { kind: 'number' } }],
        edges: [
          { source: 'txt', target: 'new' },
          { source: 'int', target: 'new' },
          { source: 'int2', target: 'new' },
        ],
      },
    });
    expect(page.nodes().some(({ id }) => id === 'new')).toBe(true);
    expect(connected()).toEqual(['int>new']);
  });

  it('does not get the place of an edge the user is moving', async () => {
    const t = await served(({ edges, nodes }) => {
      nodes.update((all) => [...all, node('other', 1200, { in: 'number', max: 1 })]);
      edges.set([edge('int', 'num')]);
    });
    const anchor = t.root.querySelector('.angular-flow__edgeupdater-target');
    if (!anchor) throw new Error('No anchor.');
    t.flow.driver.down({ x: 0, y: 0 }, { on: anchor });
    t.flow.driver.move({ x: 50, y: 300 }, { on: undefined });
    expect(t.ports().explain(connection('int2', 'num'))).toBeNull();
    await t.call('graph_addEdges', { edges: [connection('int2', 'num')] });
    t.flow.driver.up();
    await t.flow.settle();
    expect(t.connected()).toEqual(['int>num']);
  });
});
