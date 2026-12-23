import { EventType } from '@ag-ui/client';
import { AgUiFlowAdapter } from '../ag-ui/adapter';
import { ScriptedAgent, toolCall, type Script } from '../ag-ui/scripted-agent';
import type { FlowToolsOptions } from '../tools/flow-tools';
import { flow } from './setup';

function start(script: Script[], options: FlowToolsOptions = {}) {
  const { runtime, tools } = flow(options);
  const agent = new ScriptedAgent(script);
  const adapter = new AgUiFlowAdapter(agent, tools, runtime.document);
  return { runtime, agent, adapter };
}
const delta =
  (...operations: object[]) =>
  () => [{ type: EventType.STATE_DELTA, delta: operations }];

describe('AG-UI', () => {
  afterEach(() => vi.restoreAllMocks());

  it('sends the catalogue as run-input tools and the result back as a tool message', async () => {
    const { runtime, agent, adapter } = start([
      () => toolCall('c1', 'graph_addNodes', '{"nodes":[{"id":"c","position":{"x":1,"y":1}}]}'),
      () => [],
    ]);
    await adapter.run();
    expect(agent.inputs[0]?.tools.map((t) => t.name)).toEqual([
      'graph_describe',
      'graph_getNodes',
      'graph_addNodes',
      'graph_addEdges',
      'graph_remove',
    ]);
    expect(agent.inputs[1]?.messages.at(-1)).toMatchObject({
      role: 'tool',
      toolCallId: 'c1',
      content: '{"ok":true,"result":{"added":{"nodes":["c"]}}}',
    });
    expect(runtime.log.map((t) => [t.origin, t.label])).toEqual([['agent', 'graph_addNodes']]);
  });

  it('answers arguments that are not JSON with a refusal, not with a call on {}', async () => {
    const { agent, adapter } = start([() => toolCall('c1', 'graph_describe', '{"limit":'), () => []]);
    await adapter.run();
    expect(agent.inputs[1]?.messages.at(-1)).toMatchObject({ content: expect.stringContaining('not JSON') as string });
  });

  it('sends the state keyed by id and applies a delta as one transaction', async () => {
    const { runtime, agent, adapter } = start([
      delta({ op: 'replace', path: '/nodes/b/position', value: { x: 40, y: 60 } }),
    ]);
    await adapter.run();
    expect(agent.inputs[0]?.state).toMatchObject({
      nodes: { a: {}, b: { position: { x: 0, y: 100 } } },
      edges: { ab: {} },
    });
    expect(runtime.document().nodes[1]?.position).toEqual({ x: 40, y: 60 });
    expect(runtime.log.map((t) => [t.origin, t.label])).toEqual([['agent', 'graph_patch']]);
  });

  it('drops a delta that no longer applies, whole and silently, and sends the current state next', async () => {
    const warn = vi.spyOn(console, 'warn');
    const { runtime, agent, adapter } = start([
      delta(
        { op: 'replace', path: '/nodes/a/position/x', value: 5 },
        { op: 'replace', path: '/nodes/gone/position', value: { x: 1, y: 1 } },
      ),
      () => [],
    ]);
    await adapter.run();
    expect(adapter.stateResults).toMatchObject([{ ok: false, error: { code: 'rejected' } }]);
    expect(runtime.log).toHaveLength(0);
    await adapter.run();
    expect(agent.inputs[1]?.state).toMatchObject({ nodes: { a: { position: { x: 0, y: 0 } } } });
    expect(warn).not.toHaveBeenCalled();
  });

  it('asks before a delta or snapshot removes something', async () => {
    const asked: string[] = [];
    const { runtime, adapter } = start(
      [() => [{ type: EventType.STATE_SNAPSHOT, snapshot: { nodes: {}, edges: {} } }]],
      { confirm: ({ tool }) => (asked.push(tool.name), false) },
    );
    await adapter.run();
    expect(asked).toEqual(['graph_patch']);
    expect(runtime.document().nodes).toHaveLength(2);
  });

  it('refuses a delta that reaches for a prototype', async () => {
    const { adapter } = start([delta({ op: 'add', path: '/nodes/__proto__/x', value: 1 })]);
    await adapter.run();
    expect(adapter.stateResults).toMatchObject([{ ok: false }]);
    expect(({} as Record<string, unknown>)['x']).toBeUndefined();
  });
});
