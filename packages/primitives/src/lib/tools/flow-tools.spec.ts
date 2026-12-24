// What a call of an agent may do, and how it can end. The commands themselves are in `graph-tools.spec.ts`.
import { Component, Injectable, inject, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { FlowToolResult, JsonSchema } from '@wireloom/kernel';
import {
  FlowTransactions,
  NodesState,
  WlFlow,
  injectFlowRuntime,
  injectChangeInterceptor,
  provideFlowBehavior,
  provideFlowCommand,
  provideWireloom,
  type FlowCommand,
  type FlowTools,
  type ToolMetadata,
} from '@wireloom/primitives';
import { injectFlowTools, withAgentTools, type FlowToolCall } from '@wireloom/primitives/agent-tools';
import { renderOnServer } from '../testing-internal';
import { openEditor, type Start } from './tools-page.test-d';

const noInput: JsonSchema = { type: 'object', properties: {}, additionalProperties: false };

/** A command of an application, as a tool. */
const appCommand = (
  id: string,
  execute: FlowCommand['execute'],
  tool: Partial<ToolMetadata> = {},
  more: Partial<FlowCommand> = {},
) => provideFlowCommand({ id, execute, tool: { description: 'Does it.', inputSchema: noInput, ...tool }, ...more });

/** Moves a node in one step. */
const shift = (id: string): void => {
  inject(FlowTransactions).commit({ nodeChanges: [{ id, type: 'position', position: { x: 7, y: 7 } }] });
};

describe('every way a call can end', () => {
  const boom = 'the secret of the application';
  const ends: [string, Start, string, unknown, unknown][] = [
    ['an unknown tool', {}, 'graph_explode', {}, { code: 'unknown-tool' }],
    [
      'invalid input',
      {},
      'graph_moveNodes',
      { nodes: [{ id: 'a', x: '1', y: 0 }] },
      { code: 'invalid-input', issues: [{ path: '/nodes/0/x' }] },
    ],
    ['no input where some is needed', {}, 'graph_moveNodes', undefined, { code: 'invalid-input' }],
    ['a text that is not JSON', {}, 'graph_moveNodes', '{"nodes":', { code: 'invalid-input' }],
    ['a text without end', {}, 'graph_moveNodes', ' '.repeat(200_001), { code: 'invalid-input' }],
    ['a command that cannot run now', {}, 'selection_delete', {}, { code: 'unavailable' }],
    [
      'a guard that refuses',
      { rules: { beforeDelete: () => false } },
      'graph_remove',
      { nodes: ['a'] },
      { code: 'rejected', issues: [{ message: expect.stringContaining('"a"') as unknown }] },
    ],
    [
      'a guard that refuses later',
      { rules: { beforeConnect: () => Promise.resolve(false) } },
      'graph_addEdges',
      { edges: [{ source: 'b', target: 'c' }] },
      { code: 'rejected' },
    ],
    [
      'a person who says no',
      { confirm: () => Promise.resolve(false) },
      'graph_remove',
      { nodes: ['a'] },
      { code: 'rejected' },
    ],
    [
      'an answer that is not quite a yes',
      { confirm: () => 'no' as unknown as boolean },
      'graph_remove',
      { nodes: ['a'] },
      { code: 'rejected' },
    ],
    [
      'a confirmation that fails',
      { confirm: () => Promise.reject(new Error(boom)) },
      'graph_remove',
      { nodes: ['a'] },
      { code: 'failed' },
    ],
    [
      'an error in a command that has written',
      {
        providers: [
          appCommand('app.break', () => {
            shift('a');
            throw new Error(boom);
          }),
        ],
      },
      'app_break',
      {},
      { code: 'failed' },
    ],
    [
      'an error in a guard during an edit',
      {
        rules: {
          beforeConnect: () => {
            throw new Error(boom);
          },
        },
      },
      'graph_patch',
      { add: { nodes: [{ id: 'x' }], edges: [{ source: 'a', target: 'x' }] } },
      { code: 'failed' },
    ],
    [
      'an error in an interceptor',
      {
        providers: [
          ...provideFlowBehavior(() => {
            injectChangeInterceptor(() => {
              throw new Error(boom);
            });
          }),
        ],
      },
      'graph_moveNodes',
      { nodes: [{ id: 'a', x: 1, y: 1 }] },
      { code: 'failed' },
    ],
    [
      'something else than an error',
      { providers: [appCommand('app.reject', () => Promise.reject(boom as unknown as Error))] },
      'app_reject',
      {},
      { code: 'failed' },
    ],
  ];

  it.each(ends)('%s changes nothing', async (_, start, name, input, error) => {
    const { call, graph, committed, editor } = await openEditor(start);
    const before = graph();
    const answer = await call(name, input);
    expect(answer).toMatchObject({
      ok: false,
      error: { message: expect.any(String) as unknown, ...(error as object) },
    });
    expect(graph()).toEqual(before);
    expect(committed).toEqual([]);
    // The agent gets no detail of an error, and the application gets all of them.
    expect(JSON.stringify(answer)).not.toContain(boom);
    const failed = (error as { code: string }).code === 'failed';
    expect(editor.errors.filter(({ message }) => message.includes(boom))).toHaveLength(failed ? 1 : 0);
  });

  it('success changes everything', async () => {
    const { call, flow, committed } = await openEditor();
    const input = { nodes: [{ id: 'a', x: 1, y: 2 }] };
    expect(await call('graph_moveNodes', input)).toEqual({ ok: true, result: { moved: ['a'], skipped: [] } });
    // Some protocols deliver the input as text.
    input.nodes[0] = { id: 'b', x: 3, y: 4 };
    expect(await call('graph_moveNodes', JSON.stringify(input))).toMatchObject({ ok: true });
    expect([flow.node('a').position(), flow.node('b').position()]).toEqual([
      { x: 1, y: 2 },
      { x: 3, y: 4 },
    ]);
    expect(committed).toHaveLength(2);
    expect(await call('selection_clear')).toMatchObject({ error: { code: 'unavailable' } });
    expect(await call('selection_selectAll')).toEqual({ ok: true, result: null });
    expect(await call('selection_clear', '')).toEqual({ ok: true, result: null });
  });
});

describe('one call is one transaction', () => {
  it('has the origin and the name of the tool, and undo takes it back', async () => {
    const { result, graph, committed, flow, editor } = await openEditor();
    const calls: [string, unknown][] = [
      ['graph_addNodes', { nodes: [{ data: { label: 'New' } }, { id: 'x', position: { x: 5, y: 5 } }] }],
      ['graph_addEdges', { edges: [{ source: 'b', target: 'x', label: 'to' }] }],
      ['graph_updateNodes', { nodes: [{ id: 'a', data: { label: 'A' }, hidden: true, position: { x: 9, y: 9 } }] }],
      ['graph_updateEdges', { edges: [{ id: 'ab', label: 'yes', data: { weight: 1 } }] }],
      ['graph_moveNodes', { nodes: ['a', 'b'].map((id) => ({ id, x: 300, y: 300 })) }],
      [
        'graph_patch',
        {
          add: { nodes: [{ id: 'p' }, { id: 'q', parentId: 'p' }], edges: [{ source: 'p', target: 'c' }] },
          update: { nodes: [{ id: 'q', data: { label: 'Q' } }], edges: [{ id: 'ab', animated: true }] },
          remove: { nodes: ['x'] },
        },
      ],
      ['graph_remove', { nodes: ['b'] }],
    ];
    const states = [graph()];
    for (const [name, input] of calls) {
      const count = committed.length;
      await result(name, input);
      expect(committed).toHaveLength(count + 1);
      expect(committed.at(-1)?.meta).toEqual({ origin: 'agent', label: name });
      states.push(graph());
    }
    expect(editor.history().done()).toHaveLength(calls.length);
    for (const state of states.slice(0, -1).reverse()) {
      await flow.press('Control+z');
      expect(graph()).toEqual(state);
    }
  });

  it('stays one with the same origin when guards take their time', async () => {
    const seen: (string | undefined)[] = [];
    const { result, committed, graph, flow } = await openEditor({
      rules: { beforeConnect: () => Promise.resolve(true), beforeDelete: () => Promise.resolve(true) },
      providers: [
        ...provideFlowBehavior(() => {
          injectChangeInterceptor((changes, next, { origin, label }) => {
            if (label !== 'measure') seen.push(origin);
            next(changes);
          });
        }),
      ],
    });
    const before = graph();
    const patch = {
      add: {
        nodes: [{ id: 'x' }],
        edges: [
          { source: 'b', target: 'x' },
          { source: 'c', target: 'x' },
        ],
      },
      remove: { nodes: ['a'] },
    };
    expect(await result('graph_patch', patch)).toEqual({
      added: ['x', 'test-edge-1', 'test-edge-2'],
      updated: [],
      removed: ['a', 'ab'],
      skipped: [],
    });
    expect(committed.map(({ meta }) => meta)).toEqual([{ origin: 'agent', label: 'graph_patch' }]);
    expect(seen).toEqual(['agent']);
    await flow.press('Control+z');
    expect(graph()).toEqual(before);
  });

  it('is the one a key and a button make, apart from the origin', async () => {
    const changes = [];
    for (const how of ['tool', 'key', 'button']) {
      TestBed.resetTestingModule();
      const { result, flow, committed } = await openEditor();
      await flow.node('a').click();
      committed.length = 0;
      if (how === 'tool') await result('selection_delete');
      else if (how === 'key') await flow.press('Backspace');
      else await flow.runtime.commands.execute('selection.delete');
      expect(committed.map(({ meta }) => meta.origin)).toEqual([how === 'tool' ? 'agent' : expect.any(String)]);
      changes.push(committed.map(({ nodeChanges, edgeChanges }) => ({ nodeChanges, edgeChanges })));
    }
    expect(changes[0]).toEqual(changes[1]);
    expect(changes[0]).toEqual(changes[2]);
  });

  it('is not a part of a transaction or a `computed` around the call', async () => {
    const { flow, tools, committed } = await openEditor();
    const { transactions } = flow.runtime;
    const call = transactions.transact(() => tools.call('graph_moveNodes', { nodes: [{ id: 'a', x: 1, y: 1 }] }), {
      origin: 'user',
    });
    expect(await call).toMatchObject({ ok: true });
    expect(committed.map(({ meta }) => meta.origin)).toEqual(['agent']);
  });
});

describe('a controlled flow', () => {
  it('hears what an agent wants, and applies nothing itself', async () => {
    const { result, editor, graph } = await openEditor({ controlled: true });
    const before = graph();
    const patch = {
      add: { nodes: [{ id: 'x' }], edges: [{ source: 'c', target: 'a' }] },
      update: { nodes: [{ id: 'b', data: { label: 'B' } }] },
    };
    expect(await result('graph_patch', patch)).toEqual({
      added: ['x', 'test-edge-1'],
      updated: ['b'],
      removed: [],
      skipped: [],
    });
    expect(await result('graph_remove', { nodes: ['a'] })).toMatchObject({ nodes: ['a'], edges: ['ab'] });
    expect(await result('selection_set', { nodes: ['a'] })).toEqual({ nodes: ['a'], edges: [], skipped: [] });
    expect(graph()).toEqual(before);
    const types = editor.nodeChanges.map((changes) => changes.toArray().map(({ id, type }) => `${type} ${id}`));
    expect(types).toEqual([['add x', expect.stringMatching(/ b$/)], ['remove a'], ['select a']]);
    expect(editor.edgeChanges.map((changes) => changes.toArray().map(({ type }) => type))).toEqual([
      ['add'],
      ['remove'],
    ]);
  });
});

describe('the catalogue', () => {
  it('follows what can run now', async () => {
    const { names, flow } = await openEditor();
    expect(names()).toContain('graph_describe');
    expect(names()).not.toContain('selection_delete');
    await flow.node('a').click();
    expect(names()).toContain('selection_delete');
  });

  it('has a tool for every command of a complete flow, described well enough to be used', async () => {
    const { flow, names } = await openEditor();
    const commands = flow.runtime.commands.list().filter(({ id }) => !id.startsWith('history.'));
    for (const { id, title, tool } of commands) {
      expect(title, id).toBeTruthy();
      expect(tool?.description.length, id).toBeGreaterThan(80);
      expect(tool?.description.length, id).toBeLessThan(1000);
      for (const flag of ['readOnly', 'consequential', 'untrustedContent'] as const)
        expect(tool?.[flag], id).toBeDefined();
    }
    // Commands without texts for an agent are never tools.
    expect(flow.runtime.commands.list().map(({ id }) => id)).toContain('history.undo');
    expect(names().filter((name) => name.startsWith('history'))).toEqual([]);
  });

  it('is limited by `expose` and named with `prefix`', async () => {
    const { names, tools, call } = await openEditor({
      expose: ['graph.describe', 'selection.clear', 'viewport.fitView'],
      prefix: 'left_',
    });
    expect(names()).toEqual(['left_viewport_fitView', 'left_graph_describe']);
    expect(tools.tools()[1]).toMatchObject({
      command: 'graph.describe',
      title: 'Describe the diagram',
      readOnly: true,
    });
    expect(await call('left_graph_describe')).toMatchObject({ ok: true });
    for (const name of ['graph_describe', 'left_graph_remove', 'left_graph.describe', 'constructor']) {
      expect(await call(name, {})).toMatchObject({ error: { code: 'unknown-tool' } });
    }
  });

  it('keeps its tools while nothing about them changes', async () => {
    const { tools, flow } = await openEditor();
    await flow.node('a').click();
    const before = tools.tools();
    await flow.node('a').drag({ x: 10, y: 10 });
    expect(tools.tools()).toBe(before);
  });

  it('belongs to the flow it was provided for', () => {
    @Component({ selector: 'app-inside', template: '' })
    class Inside {
      readonly tools = injectFlowTools();
    }
    @Component({
      imports: [WlFlow, Inside],
      providers: [provideWireloom(withAgentTools({ expose: ['graph.describe'], prefix: 'own_' }))],
      selector: 'app-own',
      template: '<div wlFlow><app-inside /></div>',
    })
    class Own {}
    @Component({ imports: [Own, WlFlow, Inside], template: '<app-own /><div wlFlow><app-inside /></div>' })
    class Page {}
    const fixture = TestBed.createComponent(Page);
    const names = fixture.debugElement
      .queryAll((element) => element.componentInstance instanceof Inside)
      .map((element) => (element.componentInstance as Inside).tools.tools().map(({ name }) => name));
    expect(names).toEqual([['own_graph_describe'], []]);
  });

  it('serves an adapter that knows nothing else', async () => {
    /** A protocol of messages of text. */
    class Protocol {
      constructor(private readonly tools: FlowTools) {}
      async receive(message: string): Promise<string> {
        const { method, name, input } = JSON.parse(message) as { method: string; name: string; input: unknown };
        return JSON.stringify(method === 'list' ? this.tools.tools() : await this.tools.call(name, input));
      }
    }
    const { tools } = await openEditor({ expose: ['graph.updateNodes', 'graph.getNodes'] });
    const protocol = new Protocol(tools);
    const listed = JSON.parse(await protocol.receive('{"method":"list"}')) as unknown;
    expect(listed).toEqual(structuredClone(tools.tools()));
    const change = { method: 'call', name: 'graph_updateNodes', input: { nodes: [{ id: 'a', data: { label: 'Z' } }] } };
    expect(JSON.parse(await protocol.receive(JSON.stringify(change)))).toMatchObject({ result: { updated: ['a'] } });
    const read = { method: 'call', name: 'graph_getNodes', input: { search: 'z' } };
    const answer = JSON.parse(await protocol.receive(JSON.stringify(read))) as FlowToolResult;
    expect(answer).toMatchObject({ ok: true, result: { nodes: [{ id: 'a', data: { label: 'Z' } }] } });
  });
});

describe('a command of an application or a plugin', () => {
  it('is a tool, with its input checked and its defaults filled in', async () => {
    const calls: unknown[] = [];
    const inputSchema: JsonSchema = {
      type: 'object',
      properties: { side: { type: 'string', enum: ['left', 'right'], default: 'left' } },
      additionalProperties: false,
    };
    const align = appCommand('board.align', (input) => (calls.push(input), { aligned: 2 }), { inputSchema });
    const { names, result, call } = await openEditor({ providers: [align] });
    expect(names()).toContain('board_align');
    expect(await result('board_align')).toEqual({ aligned: 2 });
    expect(await call('board_align', { side: 'top' })).toMatchObject({ error: { issues: [{ path: '/side' }] } });
    expect(calls).toEqual([{ side: 'left' }]);
  });

  it('may do more than a person, because the application has written it so', async () => {
    const { result, call, flow } = await openEditor({
      rules: { nodesDraggable: false },
      providers: [
        appCommand('app.tidy', () => {
          shift('a');
        }),
      ],
    });
    expect(await call('graph_moveNodes', { nodes: [{ id: 'a', x: 1, y: 1 }] })).toMatchObject({ ok: false });
    await result('app_tidy');
    expect(flow.node('a').position()).toEqual({ x: 7, y: 7 });
  });

  it('that comes and goes is offered while it is there', async () => {
    const { flow, names } = await openEditor();
    const enabled = signal(false);
    const end = flow.runtime.commands.register({
      id: 'app.late',
      canExecute: enabled,
      execute: () => null,
      tool: { description: 'Comes later.', inputSchema: noInput },
    });
    expect(names()).not.toContain('app_late');
    enabled.set(true);
    expect(names()).toContain('app_late');
    end();
    expect(names()).not.toContain('app_late');
  });

  it('answers with plain data, whatever it returns', async () => {
    class Handle {
      readonly id = 1;
    }
    const returned = () => ({
      title: 'kept',
      element: document.body,
      run: () => 1,
      signal: signal(1),
      handle: new Handle(),
      at: new Date(0),
    });
    const { result, editor } = await openEditor({ providers: [appCommand('app.leak', returned)] });
    expect(await result('app_leak')).toEqual({ title: 'kept' });
    const [problem] = editor.errors;
    expect(problem?.message).toContain('"app.leak"');
    for (const name of ['element', 'run', 'signal', 'handle', 'at']) expect(problem?.message).toContain(name);
    expect(await result('app_leak')).toEqual({ title: 'kept' });
  });
});

describe('the reports of development mode', () => {
  // A command that is registered with the flow is reported before the application listens, so to the console.
  const reports = async (start: Start) => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { editor, names } = await openEditor(start);
    const messages = [...warn.mock.calls.map(([text]) => String(text)), ...editor.errors.map(({ message }) => message)];
    warn.mockRestore();
    // Without a listener of its own, a test hears of one problem in both places.
    const once = new Set(messages.map((text) => text.replace(/^\[Wireloom\] [\w-]+: /, '')));
    return { messages: [...once], names: names() };
  };

  it('name what is exposed and is no tool', async () => {
    const { messages, names } = await reports({
      expose: ['app.silent', 'app.wrong', 'app.gone', 'graph.find'],
      providers: [
        provideFlowCommand({ id: 'app.silent', execute: () => null }),
        appCommand('app.wrong', () => null, { inputSchema: { type: 'object', pattern: 'x' } as JsonSchema }),
      ],
    });
    expect(names).toEqual(['graph_find']);
    expect(messages).toEqual(
      expect.arrayContaining([
        expect.stringContaining('"app.silent" is exposed to agents and does not describe itself'),
        expect.stringMatching(/"app\.wrong" is not offered to agents: .*pattern/),
        expect.stringContaining('"app.gone", and there is none'),
      ]),
    );
  });

  it('name two tools with one name, and a name that is too long', async () => {
    const { messages, names } = await reports({
      prefix: 'p'.repeat(40),
      expose: ['app.a_b', 'app.a.b', `app.${'c'.repeat(30)}`],
      providers: [
        appCommand('app.a_b', () => 1),
        appCommand('app.a.b', () => 2),
        appCommand(`app.${'c'.repeat(30)}`, () => 3),
      ],
    });
    expect(names).toEqual([`${'p'.repeat(40)}app_a_b`]);
    expect(messages).toEqual([
      expect.stringContaining('"app.a_b" and "app.a.b" have one tool name'),
      expect.stringContaining('more than 64 characters'),
    ]);
  });

  it('say nothing about a flow that is all right', async () => {
    expect((await reports({})).messages).toEqual([]);
  });
});

describe('a consequential command', () => {
  it('asks in the injection context of the flow, with the checked input', async () => {
    @Injectable({ providedIn: 'root' })
    class Dialog {
      readonly asked: FlowToolCall[] = [];
    }
    const confirm = async (call: FlowToolCall): Promise<boolean> => {
      const dialog = inject(Dialog);
      const nodes = inject(NodesState);
      await Promise.resolve();
      dialog.asked.push(call);
      return nodes.ids().length === 3;
    };
    const { result, call } = await openEditor({ confirm });
    await result('graph_addEdges', { edges: [{ source: 'b', target: 'c' }] });
    const { asked } = TestBed.inject(Dialog);
    expect(asked).toEqual([]);
    expect(await result('graph_remove', { nodes: ['a'] })).toMatchObject({ nodes: ['a'], edges: ['ab'] });
    expect(asked).toEqual([
      {
        name: 'graph_remove',
        command: 'graph.remove',
        title: 'Delete nodes and edges',
        input: { nodes: ['a'] },
        signal: expect.any(AbortSignal) as AbortSignal,
      },
    ]);
    expect(await call('graph_remove', { nodes: ['b'] })).toMatchObject({ error: { code: 'rejected' } });
    // Wrong input asks nobody.
    await call('graph_remove', { nodes: 'b' });
    expect(asked).toHaveLength(2);
  });

  it('may depend on the input', async () => {
    const asked: string[] = [];
    const { result, tools } = await openEditor({ confirm: ({ name }) => (asked.push(name), true) });
    await result('graph_patch', { add: { nodes: [{}] } });
    await result('graph_patch', { remove: { nodes: [] } });
    await result('flow_setInteractive', { interactive: false });
    expect(asked).toEqual([]);
    await result('graph_patch', { remove: { nodes: ['a'] } });
    await result('flow_setInteractive', { interactive: true });
    expect(asked).toEqual(['graph_patch', 'flow_setInteractive']);
    const flags = Object.fromEntries(tools.tools().map(({ name, consequential }) => [name, consequential]));
    expect(flags).toMatchObject({ graph_remove: true, graph_patch: false, graph_addNodes: false });
  });

  it('of an application is asked for too', async () => {
    const wipe = vi.fn();
    const { call } = await openEditor({
      confirm: () => false,
      providers: [appCommand('app.wipe', wipe, { consequential: true })],
    });
    expect(await call('app_wipe')).toMatchObject({ error: { code: 'rejected' } });
    expect(wipe).not.toHaveBeenCalled();
  });

  it('runs when nobody can be asked, and development mode says so once', async () => {
    const { result, editor } = await openEditor();
    await result('graph_remove', { edges: ['ab'] });
    await result('graph_remove', { nodes: ['a'] });
    expect(editor.errors.map(({ message }) => message)).toEqual([expect.stringContaining('`confirm`')]);
  });

  it('does not run when it cannot any more after the answer', async () => {
    const answers: ((yes: boolean) => void)[] = [];
    const { call, flow, committed } = await openEditor({
      confirm: () => new Promise((resolve) => answers.push(resolve)),
    });
    await flow.node('a').click();
    const waiting = call('selection_delete');
    await flow.settle();
    flow.runtime.selection.replace({});
    committed.length = 0;
    answers[0]?.(true);
    expect(await waiting).toMatchObject({ error: { code: 'unavailable' } });
    expect(committed).toEqual([]);
  });

  it('cannot be confirmed, exposed or switched on by a tool', async () => {
    const { names } = await openEditor();
    expect(names().filter((name) => /confirm|expose|agent|tool/i.test(name))).toEqual([]);
  });
});

describe('a call that ends early', () => {
  const never = (): Promise<boolean> => new Promise(() => undefined);
  const closed = { ok: false, error: { code: 'unavailable' } };

  it('was given up before it started', async () => {
    const { tools, committed } = await openEditor();
    const input = { nodes: [{ id: 'a', x: 1, y: 1 }] };
    expect(await tools.call('graph_moveNodes', input, { signal: AbortSignal.abort() })).toMatchObject(closed);
    expect(committed).toEqual([]);
  });

  it('was given up while somebody was asked', async () => {
    const { tools, committed } = await openEditor({ confirm: never });
    const end = new AbortController();
    const call = tools.call('graph_remove', { nodes: ['a'] }, end);
    await Promise.resolve();
    end.abort();
    expect(await call).toMatchObject(closed);
    expect(committed).toEqual([]);
  });

  it('was given up while a command was at work', async () => {
    const fails = () => Promise.resolve().then(() => Promise.reject(new Error('too late')));
    const { tools } = await openEditor({ providers: [appCommand('app.slow', never), appCommand('app.fail', fails)] });
    for (const name of ['app_slow', 'app_fail']) {
      const end = new AbortController();
      const call = tools.call(name, {}, end);
      await Promise.resolve();
      end.abort();
      expect(await call).toMatchObject({ error: { message: expect.stringContaining('Read the diagram') as unknown } });
    }
  });

  it.each([
    ['confirm', { confirm: never }],
    ['a guard', { rules: { beforeDelete: never } }],
  ])('waits for %s when the flow is destroyed', async (_, start) => {
    const { tools, fixture } = await openEditor(start);
    const call = tools.call('graph_remove', { nodes: ['a'] });
    await Promise.resolve();
    fixture.destroy();
    expect(await call).toMatchObject(closed);
    expect(await tools.call('graph_remove', { nodes: ['a'] })).toMatchObject(closed);
  });
});

describe('on the server', () => {
  it('there are tools, and nothing is touched or registered', async () => {
    const names: string[] = [];
    @Component({ selector: 'app-inside', template: '{{ tools.tools().length > 0 }}' })
    class Inside {
      protected readonly tools = injectFlowTools();
      constructor() {
        names.push(...this.tools.tools().map(({ name }) => name));
        expect(injectFlowRuntime().tools).toBe(this.tools);
      }
    }
    @Component({ selector: 'app-root', imports: [Inside, WlFlow], template: '<div wlFlow><app-inside /></div>' })
    class Page {}
    const html = await renderOnServer(Page, provideWireloom(withAgentTools()));
    expect(html).toContain('true');
    expect(names).toContain('graph_describe');
  });
});
