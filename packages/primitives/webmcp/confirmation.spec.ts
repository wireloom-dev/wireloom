import { TestBed } from '@angular/core/testing';
import type { FlowToolCall } from '@wireloom/primitives/agent-tools';
import { WebMcpTestingController, provideWebMcpTesting } from '@wireloom/primitives/webmcp/testing';
import { openPage, type Start } from './diagrams.test-d';

// Through the controller: what an agent asks takes the path of a call from the browser.

/** A page, its agent, and a user who has not answered yet. */
async function open(start: Start = {}) {
  let answer: (yes: boolean) => void = () => {
    throw new Error('Nobody was asked.');
  };
  const confirm = vi.fn<(call: FlowToolCall) => Promise<boolean>>(
    () =>
      new Promise<boolean>((resolve) => {
        answer = resolve;
      }),
  );
  const opened = await openPage({ confirm, ...start, providers: provideWebMcpTesting() });
  const transactions: string[] = [];
  opened.flow.runtime.events.on('transaction', ({ meta }) => transactions.push(meta.label ?? ''));
  const agent = TestBed.inject(WebMcpTestingController);
  const asked = () =>
    vi.waitFor(() => {
      expect(confirm).toHaveBeenCalled();
    });
  return {
    ...opened,
    agent,
    confirm,
    transactions,
    asked,
    answer: (yes: boolean) => {
      answer(yes);
    },
  };
}

const removeA = { nodes: ['a'] };
const refusal = (code: string) => ({ ok: false, error: { code, message: expect.any(String) as string } });

describe('WebMcpTestingController', () => {
  it('lists what the flow registered, with the annotations, and nothing reaches the browser', async () => {
    const registerTool = vi.fn();
    Object.defineProperty(document, 'modelContext', { configurable: true, value: { registerTool } });
    try {
      const { agent, page, settle } = await open();
      expect(agent.tools().map(({ name }) => name)).toEqual(['app_save', 'graph_addNodes', 'graph_remove']);
      expect(agent.tools()[2]).toEqual({
        name: 'graph_remove',
        title: expect.any(String) as string,
        description: expect.any(String) as string,
        inputSchema: expect.objectContaining({ type: 'object' }) as object,
        annotations: { readOnlyHint: false, consequentialHint: true, untrustedContentHint: false },
      });
      expect(agent.tools()[0]).not.toHaveProperty('title');
      expect(registerTool).not.toHaveBeenCalled();
      page.left.set(false);
      await settle();
      expect(agent.tools()).toEqual([]);
      await expect(agent.call('app_save', {})).rejects.toThrow('No tool "app_save" is registered. There are: none.');
    } finally {
      Reflect.deleteProperty(document, 'modelContext');
    }
  });

  it('calls a tool as an agent does: a copy goes in and a copy comes out', async () => {
    const { agent, nodes } = await open();
    const added = await agent.call('graph_addNodes', { nodes: [{ id: 'c', data: { label: 'C', at: new Date(0) } }] });
    expect(added).toMatchObject({ ok: true });
    expect(nodes()).toEqual(['a', 'b', 'c']);
    expect(await agent.call('graph_addNodes', undefined)).toMatchObject(refusal('invalid-input'));
    await expect(agent.call('graph_paint', {})).rejects.toThrow('There are: app_save, graph_addNodes, graph_remove.');
  });

  it('keeps the rules of a browser for names', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { agent, problems } = await open({ right: true });
    expect(agent.tools()).toHaveLength(3);
    expect(problems()).toEqual([expect.stringContaining('"Duplicate tool name". The flow "left" has registered it.')]);
    const controller = agent as unknown as {
      register(tool: { name: string }, options: { signal: AbortSignal }): Promise<void>;
    };
    const { signal } = new AbortController();
    for (const name of ['', 'a b', 'x'.repeat(129)]) {
      await expect(controller.register({ name }, { signal })).rejects.toThrow('Invalid tool name');
    }
    await expect(controller.register({ name: 'late' }, { signal: AbortSignal.abort() })).rejects.toThrow();
    vi.restoreAllMocks();
  });
});

describe('a consequential call', () => {
  it('waits for the user, and a yes is one step', async () => {
    const { agent, answer, asked, confirm, nodes, transactions } = await open();
    const call = agent.call('graph_remove', removeA);
    await asked();
    expect(confirm.mock.calls[0]?.[0]).toMatchObject({ name: 'graph_remove', command: 'graph.remove', input: removeA });
    expect(nodes()).toEqual(['a', 'b']);
    answer(true);
    expect(await call).toMatchObject({ ok: true });
    expect(nodes()).toEqual(['b']);
    expect(transactions).toEqual(['graph_remove']);
  });

  it('is refused by a no', async () => {
    const { agent, answer, asked, nodes, transactions } = await open();
    const call = agent.call('graph_remove', removeA);
    await asked();
    answer(false);
    expect(await call).toMatchObject(refusal('rejected'));
    expect(nodes()).toEqual(['a', 'b']);
    expect(transactions).toEqual([]);
  });

  it('that the agent ends does not wait any more, and a yes that comes too late changes nothing', async () => {
    const { agent, answer, asked, confirm, nodes, settle, transactions } = await open();
    const stop = new AbortController();
    const call = agent.call('graph_remove', removeA, { signal: stop.signal });
    await asked();
    stop.abort();
    expect(await call).toMatchObject(refusal('unavailable'));
    answer(true);
    await settle();
    expect(nodes()).toEqual(['a', 'b']);
    expect(transactions).toEqual([]);
    // Ended before it began: nobody is asked.
    expect(await agent.call('graph_remove', removeA, { signal: stop.signal })).toMatchObject(refusal('unavailable'));
    expect(confirm).toHaveBeenCalledTimes(1);
  });

  it('ends with the flow, and a yes that comes too late changes nothing', async () => {
    const { agent, answer, asked, page, settle, transactions } = await open();
    const call = agent.call('graph_remove', removeA);
    await asked();
    page.left.set(false);
    await settle();
    expect(await call).toMatchObject(refusal('unavailable'));
    expect(agent.tools()).toEqual([]);
    answer(true);
    await settle();
    // Nothing went through the one write path.
    expect(transactions).toEqual([]);
  });
});
