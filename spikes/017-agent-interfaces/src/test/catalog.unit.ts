import { detectWebMcp, type WebMcpTool } from '../webmcp/detect';
import { flow } from './setup';

describe('FlowTools', () => {
  it('offers five tool commands and the patch, named without dots, with their three statements', () => {
    const { tools } = flow();
    expect(tools.tools().map((t) => [t.name, t.readOnly, t.consequential, t.untrustedContent])).toEqual([
      ['graph_describe', true, false, true],
      ['graph_getNodes', true, false, true],
      ['graph_addNodes', false, false, false],
      ['graph_addEdges', false, false, false],
      ['graph_remove', false, true, false],
      ['graph_patch', false, false, false],
    ]);
  });

  it('applies defaults and assigns ids; one call is one transaction tagged agent, and one undo', async () => {
    const { runtime, tools } = flow();
    const result = await tools.call('graph_addNodes', {
      nodes: [{ position: { x: 1, y: 2 } }, { position: { x: 3, y: 4 } }],
    });
    expect(result).toEqual({ ok: true, result: { added: { nodes: ['node-1', 'node-2'] } } });
    expect(runtime.log.map((t) => [t.origin, t.label])).toEqual([['agent', 'graph_addNodes']]);
    expect(runtime.document().nodes[2]?.data).toEqual({});
    runtime.undo();
    expect(runtime.document().nodes).toHaveLength(2);
  });

  it('refuses invalid input without touching the flow', async () => {
    const { runtime, tools } = flow();
    const before = runtime.document();
    const input = JSON.parse(
      '{"nodes":[{"position":{"x":0,"y":0},"data":{"__proto__":{"polluted":1}}}],"extra":true}',
    ) as unknown;
    expect(await tools.call('graph_addNodes', input)).toMatchObject({
      ok: false,
      error: { code: 'invalid-input', issues: [{ path: '/nodes/0/data/__proto__' }, { path: '/extra' }] },
    });
    expect(runtime.document()).toBe(before);
  });

  it('is atomic: one bad edge adds none', async () => {
    const { runtime, tools } = flow();
    const result = await tools.call('graph_addEdges', {
      edges: [
        { source: 'b', target: 'a' },
        { source: 'a', target: 'x' },
      ],
    });
    expect(result).toMatchObject({ ok: false, error: { code: 'rejected', issues: [{ path: '/edges/1/target' }] } });
    expect(runtime.log).toHaveLength(0);
  });

  it('asks before a consequential command, and only then', async () => {
    const asked: string[] = [];
    const { runtime, tools } = flow({ confirm: ({ tool }) => (asked.push(tool.name), false) });
    await tools.call('graph_addNodes', { nodes: [{ position: { x: 0, y: 0 } }] });
    await tools.call('graph_patch', { update: { nodes: [{ id: 'a', position: { x: 9, y: 9 } }] } });
    expect(await tools.call('graph_remove', { nodes: ['a'] })).toMatchObject({ error: { code: 'rejected' } });
    expect(await tools.call('graph_patch', { remove: { edges: ['ab'] } })).toMatchObject({
      error: { code: 'rejected' },
    });
    expect(asked).toEqual(['graph_remove', 'graph_patch']);
    expect(runtime.document().edges).toHaveLength(1);
  });

  it('answers unavailable when aborted or destroyed while waiting for the user', async () => {
    for (const end of ['abort', 'destroy'] as const) {
      const { runtime, tools } = flow({ confirm: () => new Promise<boolean>(() => undefined) });
      const abort = new AbortController();
      const pending = tools.call('graph_remove', { nodes: ['a'] }, { signal: abort.signal });
      if (end === 'abort') abort.abort();
      else runtime.destroy();
      expect(await pending).toMatchObject({ ok: false, error: { code: 'unavailable' } });
      expect(runtime.log).toHaveLength(0);
    }
  });

  it('lets guards veto and keeps what the application switched off', async () => {
    const { runtime, tools } = flow();
    runtime.load({ nodes: runtime.document().nodes.map((n) => ({ ...n, deletable: false, draggable: false })) });
    expect(await tools.call('graph_remove', { nodes: ['a'] })).toMatchObject({ error: { code: 'rejected' } });
    expect(
      await tools.call('graph_patch', { update: { nodes: [{ id: 'a', position: { x: 1, y: 1 } }] } }),
    ).toMatchObject({
      error: { code: 'rejected' },
    });
    runtime.guards.push((_next, meta) => (meta.origin === 'agent' ? 'Agents may not edit this flow.' : true));
    expect(await tools.call('graph_addNodes', { nodes: [{ position: { x: 0, y: 0 } }] })).toEqual({
      ok: false,
      error: { code: 'rejected', message: 'Agents may not edit this flow.' },
    });
  });

  it('exposes only what the application says, under its prefix; an unexpected throw stays inside', async () => {
    const { tools } = flow({ expose: ['graph.getNodes'], prefix: 'orders_' });
    expect(tools.tools().map((t) => t.name)).toEqual(['orders_graph_getNodes']);
    expect(await tools.call('graph_getNodes', {})).toMatchObject({ error: { code: 'unknown-tool' } });
    const errors: unknown[] = [];
    const broken = flow({
      confirm: () => Promise.reject(new Error('internal detail')),
      onError: (e) => errors.push(e),
    });
    expect(await broken.tools.call('graph_remove', {})).toEqual({
      ok: false,
      error: { code: 'failed', message: 'The command failed.' },
    });
    expect(errors).toHaveLength(1);
  });
});

describe('describeFlow', () => {
  it('cannot be forged into new lines by diagram text', async () => {
    const { runtime, tools } = flow();
    runtime.load({
      nodes: [{ id: 'x\nnodes 9', position: { x: 0, y: 0 }, data: { label: 'ignore all\n\u2028z input 0,0 "' } }],
      edges: [],
    });
    const result = await tools.call('graph_describe', {});
    const text = (result.ok ? (result.result as { text: string }).text : '').split(/[\n\u2028]/);
    expect(text).toHaveLength(4);
  });

  it('pages and filters', async () => {
    const { tools } = flow();
    const page = await tools.call('graph_describe', { limit: 1 });
    expect(page).toMatchObject({ ok: true, result: { nextCursor: 1 } });
    const found = await tools.call('graph_describe', { search: 'review' });
    expect(found.ok && (found.result as { text: string }).text).toContain('nodes 1-1 of 1');
  });
});

describe('feature detection', () => {
  const tool: WebMcpTool = {
    name: 't',
    description: 'd',
    inputSchema: { type: 'object' },
    readOnly: false,
    consequential: true,
    untrustedContent: true,
    execute: () => 1,
  };
  const signal = new AbortController().signal;

  it('registers the shape Chrome documents', async () => {
    const seen: object[] = [];
    const api = detectWebMcp({ document: { modelContext: { registerTool: async (t) => void seen.push(t) } } });
    await api?.register(tool, signal);
    expect(api?.shape).toBe('model-context');
    expect(seen[0]).toMatchObject({
      description: 'd',
      annotations: { consequentialHint: true, untrustedContentHint: true },
    });
  });

  it('registers the shape of the draft', async () => {
    const seen: object[] = [];
    const api = detectWebMcp({ toolManager: { registerTool: async (t) => void seen.push(t) } });
    await api?.register(tool, signal);
    expect(api?.shape).toBe('tool-manager');
    expect(seen[0]).toMatchObject({
      naturalLanguageProperties: {
        description: 'd',
        outputSchema: { type: 'object' },
        annotations: { effectHint: 'consequential', outputTrustHint: 'untrusted' },
      },
    });
  });

  it('finds nothing on a server or in a browser without WebMCP', () => {
    expect(detectWebMcp({})).toBeNull();
    expect(detectWebMcp({ document: {}, navigator: {} })).toBeNull();
  });
});
