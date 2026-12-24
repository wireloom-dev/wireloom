import { TestBed } from '@angular/core/testing';
import { Asked, answerOf, callOf, idle, open } from './ag-ui-page.test-d';
import { injectAgUi } from './public-api';

const start = { type: 'RUN_STARTED', threadId: 't', runId: '1' };

describe('what the run input gets', () => {
  it('has the exposed tools, and follows the catalogue', async () => {
    const { agUi, page } = await open({ expose: ['graph.getNodes', 'viewport.fitView'], prefix: 'flow_' });
    expect(agUi.tools().map(({ name }) => name)).toEqual(['flow_viewport_fitView', 'flow_graph_getNodes']);
    for (const tool of agUi.tools()) {
      expect(Object.keys(tool)).toEqual(['name', 'description', 'parameters']);
      expect(tool.description.length).toBeGreaterThan(20);
      expect(tool.parameters).toMatchObject({ type: 'object' });
    }
    expect(page.transactions).toEqual([]);
  });

  it('follows the flow: a tool that cannot run now is not in it', async () => {
    const { agUi, flow, page } = await open();
    const names = () => agUi.tools().map(({ name }) => name);
    expect(names()).not.toContain('selection_delete');
    page.nodes.update((nodes) => nodes.map((node) => ({ ...node, selected: node.id === 'a' })));
    await flow.settle();
    expect(names()).toContain('selection_delete');
  });

  it('says in a sentence what is selected and what is visible', async () => {
    const { agUi, flow, page } = await open();
    const values = () => agUi.context().map(({ value }) => value);
    expect(values()).toEqual([
      'Nothing is selected.',
      'The user sees the area from x 0, y 0 to x 800, y 600, at 100 % zoom.',
    ]);
    page.nodes.update((nodes) => nodes.map((node) => ({ ...node, selected: node.id.length === 1 })));
    page.edges.update((edges) => edges.map((edge) => ({ ...edge, selected: true })));
    await flow.pan({ x: -100, y: 50 });
    await flow.settle();
    expect(values()).toEqual([
      'The user has selected the nodes "a", "b" and the edge "ab".',
      'The user sees the area from x 100, y -50 to x 900, y 550, at 100 % zoom.',
    ]);
  });

  it('names only what the agent may read', async () => {
    const { agUi, flow, page } = await open({
      expose: ['selection.get'],
      project: { node: (node) => (node.id === 'a' ? { id: 'a' } : {}) },
    });
    page.nodes.update((nodes) => nodes.map((node) => ({ ...node, selected: true })));
    await flow.settle();
    expect(agUi.context().map(({ value }) => value)).toEqual(['The user has selected the node "a".']);
    expect(agUi.state()).toEqual({});
  });

  it('is empty without agent tools, and nothing the agent sends does anything', async () => {
    const { agUi, page, send, snapshot, refusal } = await open(false);
    expect([agUi.tools(), agUi.context(), agUi.state()]).toEqual([[], [], {}]);
    expect(await send(...callOf('c', 'graph_remove', { nodes: ['a'] }))).toEqual([]);
    await snapshot({ nodes: {}, edges: {} });
    expect(refusal()).toEqual(['unavailable']);
    expect(page.transactions).toEqual([]);
  });

  it('needs a flow around the caller', () => {
    expect(() => TestBed.runInInjectionContext(injectAgUi)).toThrow('wl-flow-provider');
  });
});

describe('a tool call', () => {
  it('runs after its end event, and is answered with the result', async () => {
    const { agUi, page, node } = await open();
    const [first, ...rest] = callOf('c1', 'graph_moveNodes', { nodes: [{ id: 'a', x: 50, y: 60 }] });
    const last = rest.pop();
    if (!first || !last) throw new Error('A call has events.');
    for (const event of [start, first, ...rest]) expect(await agUi.handle(event)).toEqual([]);
    expect(page.transactions).toEqual([]);
    const [message] = await agUi.handle(last);
    expect(message).toMatchObject({ id: 'c1-result', role: 'tool', toolCallId: 'c1' });
    expect(message).not.toHaveProperty('error');
    expect(message && answerOf(message).ok).toBe(true);
    expect(node('a')?.position).toEqual({ x: 50, y: 60 });
    expect(page.transactions.map(({ meta }) => meta.origin)).toEqual(['agent']);
  });

  it.each([
    ['invalid JSON', '{"nodes": ['],
    ['a wrong field', { nodes: [{ id: 'a', x: 'left', y: 0 }] }],
    ['too much text', `{"nodes": "${'x'.repeat(200_000)}"}`],
    ['prototype keys', '{"nodes": [], "__proto__": {"polluted": true}}'],
  ])('is refused with %s, and changes nothing', async (_, input) => {
    const { page, call } = await open();
    const message = await call('graph_moveNodes', input);
    expect(answerOf(message)).toMatchObject({ ok: false, error: { code: 'invalid-input' } });
    expect(message.error).toBe(answerOf(message).error?.message);
    expect(page.transactions).toEqual([]);
    expect({}).not.toHaveProperty('polluted');
  });

  it('is refused when the stream has mixed up two calls', async () => {
    const { page, send } = await open();
    const [begin, ...rest] = callOf('c', 'graph_remove', { nodes: ['a'] });
    if (!begin) throw new Error('A call has a start.');
    const [message] = await send(begin, { ...begin, toolCallName: 'graph_getNodes' }, ...rest);
    expect(message && answerOf(message)).toMatchObject({ ok: false, error: { code: 'invalid-input' } });
    expect(page.nodes()).toHaveLength(4);
  });

  it('without arguments is a call with none', async () => {
    const { call } = await open();
    expect(answerOf(await call('graph_describe', '')).ok).toBe(true);
  });

  it('is for somebody else when the flow does not have the tool', async () => {
    const { send } = await open({ prefix: 'left_', expose: ['graph.describe'] });
    expect(await send(...callOf('1', 'search_web', {}), ...callOf('2', 'graph_describe', {}))).toEqual([]);
    expect(await send(...callOf('3', 'left_graph_remove', {}))).toEqual([]);
    expect(await send(...callOf('4', 'left_graph_describe', {}))).toHaveLength(1);
  });

  it('waits for the application when it destroys work, and is answered with a no', async () => {
    const asked = new Asked();
    const { page, agUi, node } = await open({ confirm: asked.confirm });
    const events = callOf('c', 'graph_remove', { nodes: ['a'] });
    const answers = Promise.all(events.map((event) => agUi.handle(event)));
    await idle();
    expect(asked.calls).toMatchObject([{ name: 'graph_remove', command: 'graph.remove', input: { nodes: ['a'] } }]);
    expect(node('a')).toBeDefined();
    asked.answer(false);
    const [message] = (await answers).flat();
    expect(message && answerOf(message)).toMatchObject({ ok: false, error: { code: 'rejected' } });
    expect(page.transactions).toEqual([]);
  });

  it('does not wait for another one that waits for an answer', async () => {
    const asked = new Asked();
    const { agUi, send } = await open({ confirm: asked.confirm });
    const slow = Promise.all(callOf('slow', 'graph_remove', { nodes: ['a'] }).map((event) => agUi.handle(event)));
    const [fast] = await send(...callOf('fast', 'graph_describe', {}));
    expect(fast?.toolCallId).toBe('fast');
    asked.answer(true);
    const [message] = (await slow).flat();
    expect(message && answerOf(message).ok).toBe(true);
  });

  it('sees the state changes that came before it', async () => {
    const { send } = await open();
    const [message] = await send(
      { type: 'STATE_DELTA', delta: [{ op: 'replace', path: '/nodes/a/position', value: { x: 7, y: 7 } }] },
      ...callOf('c', 'graph_getNodes', { ids: ['a'] }),
    );
    expect(message?.content).toContain('"x":7');
  });

  it('that waits for an answer ends with the component, and later ones say that the flow has gone', async () => {
    const asked = new Asked();
    const { page, agUi, flow } = await open({ confirm: asked.confirm });
    const waiting = Promise.all(callOf('c', 'graph_remove', { nodes: ['a'] }).map((event) => agUi.handle(event)));
    await idle();
    page.isShown.set(false);
    await flow.settle();
    expect(asked.calls[0]?.signal.aborted).toBe(true);
    asked.answer(true);
    const later = Promise.all(callOf('d', 'graph_describe', {}).map((event) => agUi.handle(event)));
    for (const [message] of [(await waiting).flat(), (await later).flat()]) {
      expect(message && answerOf(message)).toMatchObject({ ok: false, error: { code: 'unavailable' } });
    }
    expect(page.nodes()).toHaveLength(4);
  });

  it.each(['cancel', 'RUN_ERROR'])('ends with %s while it waits, and nothing is changed', async (how) => {
    const asked = new Asked();
    const { page, agUi } = await open({ confirm: asked.confirm });
    const waiting = Promise.all(
      [start, ...callOf('c', 'graph_remove', { nodes: ['a'] })].map((event) => agUi.handle(event)),
    );
    await idle();
    if (how === 'cancel') agUi.cancel();
    else await agUi.handle({ type: how, message: 'Gone' });
    const [message] = (await waiting).flat();
    expect(message && answerOf(message)).toMatchObject({ ok: false, error: { code: 'unavailable' } });
    expect(asked.calls[0]?.signal.aborted).toBe(true);
    expect(agUi.run.status()).toBe(how === 'cancel' ? 'cancelled' : 'failed');
    expect(page.nodes()).toHaveLength(4);
  });
});

describe('a run that was given up', () => {
  it('has no more to say, until the next one starts', async () => {
    const { agUi, page, send, delta } = await open();
    const events = callOf('c', 'graph_remove', { nodes: ['a'] });
    await send(start, ...events.slice(0, 2));
    agUi.cancel();
    expect(await send(...events.slice(2), ...callOf('d', 'graph_remove', { nodes: ['b'] }))).toEqual([]);
    await delta({ op: 'remove', path: '/nodes/a' });
    expect(page.nodes()).toHaveLength(4);
    expect(agUi.run.status()).toBe('cancelled');
    await send({ ...start, runId: '2' }, ...callOf('d', 'graph_remove', { nodes: ['b'] }));
    expect(page.nodes()).toHaveLength(3);
  });
});

describe('events that are none', () => {
  it.each([null, undefined, 7, 'RUN_STARTED', [], {}, { type: 7 }, { type: 'NEW_IN_2.0' }])(
    '%j does nothing',
    async (event) => {
      const { agUi, page } = await open();
      expect(await agUi.handle(event as never)).toEqual([]);
      expect(agUi.run.status()).toBe('idle');
      expect(page.transactions).toEqual([]);
    },
  );
});

describe('the run', () => {
  it('is the same for everybody in the flow, and has the nodes of its steps', async () => {
    const { agUi, page, flow, send } = await open();
    const nodes = agUi.run.nodes({ read: 'a', write: 'b' });
    const seen: string[] = [];
    const look = () => seen.push([...nodes()].map(([id, status]) => `${id} ${status}`).join(', '));
    await send(start, { type: 'STEP_STARTED', stepName: 'read' });
    look();
    const [before, step] = [nodes(), agUi.run.steps()[0]];
    await send({ type: 'STEP_STARTED', stepName: 'read' }, { type: 'SUBAGENT_STARTED', subagentRunId: 's', name: 'S' });
    expect(nodes()).toBe(before);
    expect(step).toEqual({ name: 'read', status: 'running' });
    expect(agUi.run.agents()).toEqual([{ id: 's', name: 'S', status: 'running' }]);
    const interrupts = [{ id: 'i', reason: 'approval' }];
    await send({ type: 'RUN_FINISHED', runId: '1', outcome: { type: 'interrupt', interrupts } });
    look();
    expect(agUi.run.interrupts()).toEqual(interrupts);
    // Another component of the same flow.
    page.isShown.set(false);
    await flow.settle();
    page.isShown.set(true);
    await flow.settle();
    expect(page.agent()?.agUi).not.toBe(agUi);
    expect(page.agent()?.agUi.run.status()).toBe('interrupted');
    await send({ ...start, runId: '2' }, { type: 'RUN_ERROR', message: 'No' });
    look();
    expect(seen).toEqual(['a running', 'a interrupted', 'a failed']);
    expect(agUi.run.error()).toEqual({ message: 'No' });
  });
});

it('a scripted stream drives every path, without a network or a model', async () => {
  const { page, agUi, send, node, refusal } = await open({ confirm: () => true });
  const { run } = agUi;
  const seen: unknown[] = [];
  const look = () => seen.push([run.status(), page.nodes().length, refusal()?.[0]]);

  const position = { x: 0, y: 0 };
  await send(
    start,
    { type: 'STEP_STARTED', stepName: 'draw' },
    { type: 'STATE_SNAPSHOT', snapshot: { nodes: { one: { position, data: { label: 'One' } } }, edges: {} } },
    { type: 'STATE_DELTA', delta: [{ op: 'add', path: '/nodes/two', value: { position: { x: 200, y: 0 } } }] },
  );
  look();
  await send({ type: 'STATE_DELTA', delta: [{ op: 'remove', path: '/nodes/three' }] });
  look();
  expect(Object.keys(agUi.state().nodes ?? {})).toEqual(['one', 'two']);

  const edge = { edges: [{ source: 'one', target: 'two' }] };
  const [answer] = await send(...callOf('c', 'graph_addEdges', edge));
  expect(answer && answerOf(answer).ok).toBe(true);
  expect(page.edges()).toHaveLength(1);

  await send({
    type: 'RUN_FINISHED',
    runId: '1',
    outcome: { type: 'interrupt', interrupts: [{ id: 'i', reason: 'r' }] },
  });
  look();
  await send({ ...start, runId: '2', input: { resume: [{ interruptId: 'i', status: 'resolved' }] } });
  look();
  expect(run.steps()).toEqual([{ name: 'draw', status: 'running' }]);
  await send({ type: 'RUN_ERROR', message: 'The model is gone', code: 'model' });
  look();
  expect(run.error()).toEqual({ message: 'The model is gone', code: 'model' });
  expect(node('one')?.data).toEqual({ label: 'One' });
  expect(seen).toEqual([
    ['running', 2, undefined],
    ['running', 2, 'rejected'],
    ['interrupted', 2, 'rejected'],
    ['running', 2, 'rejected'],
    ['failed', 2, 'rejected'],
  ]);
});
