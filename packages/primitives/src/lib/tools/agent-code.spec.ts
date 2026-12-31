import { Component, PLATFORM_ID, inject } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FlowCommands, WlFlow, provideWireloom } from '@wireloom/primitives';
import { withAgentCode } from '@wireloom/primitives/agent-code';
import {
  injectFlowTools,
  withAgentTools,
  type AgentToolOptions,
  type FlowToolCall,
} from '@wireloom/primitives/agent-tools';
import { provideWireloomTesting } from '@wireloom/primitives/testing';
import { openEditor } from './tools-page.test-d';

const open = (options: AgentToolOptions = {}, code = withAgentCode()) =>
  openEditor({ ...options, providers: [provideWireloom(code)] });

describe('code of an agent', () => {
  it('uses the API of the flow in one step that undo takes back, and returns plain data', async () => {
    const { result, editor, flow, committed, graph } = await open();
    const before = graph();
    const code = `
      flow.addNodes({ id: 'made', position: { x: 5, y: 5 }, data: {} });
      flow.updateNodeData('a', { seen: true });
      return { ids: flow.getNodes().length > 0, at: runtime.viewport.viewport().zoom }; // the end`;
    expect(await result('flow_runCode', { code })).toEqual({ value: { ids: true, at: 1 } });
    await flow.settle();
    expect(editor.nodes()?.some(({ id }) => id === 'made')).toBe(true);
    expect(committed.at(-1)?.meta.origin).toBe('agent');
    void flow.runtime.commands.execute('history.undo');
    await flow.settle();
    expect(graph()).toEqual(before);
  });

  it('may wait, and returns nothing when it has nothing to return', async () => {
    const { result } = await open();
    expect(await result('flow_runCode', { code: 'await Promise.resolve(); return 7' })).toEqual({ value: 7 });
    expect(await result('flow_runCode', { code: 'const a = 1' })).toEqual({});
  });

  it.each([
    ['return nope.x', 'ReferenceError'],
    ['return (', 'SyntaxError'],
    ["await null; throw new Error('late')", 'Error: late'],
  ])('says what is wrong with %j', async (code, message) => {
    const { result } = await open();
    const { error } = (await result('flow_runCode', { code })) as { error?: string };
    expect(error).toContain(message);
  });

  it('is asked about first, with the code', async () => {
    const confirm = vi.fn<(call: FlowToolCall) => boolean>(() => false);
    const { call, graph } = await open({ confirm });
    const before = graph();
    const input = { code: 'flow.setNodes([])' };
    expect(await call('flow_runCode', input)).toMatchObject({ ok: false, error: { code: 'rejected' } });
    expect(confirm.mock.lastCall?.[0]).toMatchObject({ command: 'flow.runCode', input });
    expect(graph()).toEqual(before);
  });

  it('can be run by something else', async () => {
    const compile = vi.fn(() => () => 'from a sandbox');
    const { result } = await open({}, withAgentCode({ compile }));
    expect(await result('flow_runCode', { code: 'return 1' })).toEqual({ value: 'from a sandbox' });
    expect(compile).toHaveBeenCalledWith(expect.stringContaining('return 1'), ['flow', 'runtime']);
  });

  it('is no tool by default, with full access, or when it is not exposed', async () => {
    const names = async (options: AgentToolOptions, has: boolean) => {
      const { tools } = await (has ? open(options) : openEditor(options));
      return tools.tools().map(({ name }) => name);
    };
    expect(await names({}, false)).not.toContain('flow_runCode');
    TestBed.resetTestingModule();
    expect(await names({ access: 'full' }, false)).not.toContain('flow_runCode');
    TestBed.resetTestingModule();
    expect(await names({ expose: ['graph.getNodes'] }, true)).not.toContain('flow_runCode');
  });

  it('never runs on the server', async () => {
    @Component({ selector: 'app-inside', template: '' })
    class Inside {
      readonly commands = inject(FlowCommands);
      readonly tools = injectFlowTools();
    }
    @Component({ imports: [Inside, WlFlow], template: `<div wlFlow><app-inside /></div>` })
    class Page {}
    const compile = vi.fn();
    TestBed.configureTestingModule({
      providers: [
        provideWireloomTesting(),
        provideWireloom(withAgentTools(), withAgentCode({ compile })),
        { provide: PLATFORM_ID, useValue: 'server' },
      ],
    });
    const fixture = TestBed.createComponent(Page);
    await fixture.whenStable();
    const inside = fixture.debugElement.children[0]?.children[0]?.componentInstance as Inside;
    const answer = await inside.commands.execute('flow.runCode', { code: 'return 1' });
    expect(answer).toEqual({ error: 'Error: Code of an agent runs only in a browser, never on the server.' });
    expect(compile).not.toHaveBeenCalled();
  });
});
