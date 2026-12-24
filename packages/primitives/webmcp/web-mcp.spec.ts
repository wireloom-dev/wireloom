import { InjectionToken, inject } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { FlowToolResult } from '@wireloom/kernel';
import { provideWireloom } from '@wireloom/primitives';
import { renderOnServer } from '../src/lib/testing-internal';
import { Diagrams, agentProviders, canSave, openPage } from './diagrams.test-d';
import { WEB_MCP_BINDING, withWebMcp } from './public-api';

// A stand-in for the browser in both shapes, against the binding the application ships. `e2e/agents` has the real one.

interface Registered {
  readonly tool: Readonly<Record<string, unknown>> & {
    readonly name: string;
    readonly execute: (input: unknown, options?: { signal: AbortSignal }) => Promise<FlowToolResult>;
  };
  readonly options: { readonly signal: AbortSignal } & Readonly<Record<string, unknown>>;
}

/** The part of WebMCP the binding uses, as Chromium 158 behaves. */
class Browser {
  readonly tools = new Map<string, Registered>();
  /** Every registration that was tried, in order. */
  readonly seen: Registered[] = [];

  async registerTool(tool: Registered['tool'], options: Registered['options']): Promise<void> {
    this.seen.push({ tool, options });
    await Promise.resolve();
    options.signal.throwIfAborted();
    if (this.tools.has(tool.name)) throw new Error('Duplicate tool name');
    this.tools.set(tool.name, { tool, options });
    options.signal.addEventListener('abort', () => this.tools.delete(tool.name));
  }

  names(): string[] {
    return [...this.tools.keys()].sort();
  }

  tool(name: string): Registered {
    const found = this.tools.get(name);
    if (!found) throw new Error(`There is no tool "${name}".`);
    return found;
  }
}

let undo: (() => void)[] = [];

/** Puts a value where the browser has it. */
function put(target: object, name: string, value: unknown): void {
  Object.defineProperty(target, name, { configurable: true, value });
  undo.push(() => Reflect.deleteProperty(target, name));
}

/** A page in Chrome with the flag. */
function inChrome(): Browser {
  const browser = new Browser();
  put(document, 'modelContext', browser);
  return browser;
}

afterEach(() => {
  for (const each of undo) each();
  undo = [];
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const names = ['app_save', 'graph_addNodes', 'graph_remove'];

describe('withWebMcp()', () => {
  it('registers every tool of the catalogue after the first render', async () => {
    const browser = inChrome();
    const { flow, problems } = await openPage();
    expect(browser.names()).toEqual(names);
    expect(browser.names()).toEqual(
      flow.runtime.tools
        .tools()
        .map(({ name }) => name)
        .sort(),
    );
    expect(problems()).toEqual([]);
  });

  it('registers all built-in tools without `expose`, and keeps the names Chrome recommends', async () => {
    const browser = inChrome();
    const { problems } = await openPage({ expose: undefined as never });
    expect(browser.names().length).toBeGreaterThan(20);
    expect(browser.names()).toContain('graph_describe');
    expect(problems()).toEqual([]);
  });

  it('registers nothing without withAgentTools()', async () => {
    const browser = inChrome();
    TestBed.configureTestingModule({ providers: [provideWireloom(withWebMcp())] });
    await TestBed.createComponent(Diagrams).whenStable();
    expect(browser.seen).toEqual([]);
  });

  it('says what a tool does in the words of Chrome', async () => {
    const browser = inChrome();
    await openPage({ expose: ['graph.remove', 'app.save', 'graph.describe'] });
    const { execute, ...remove } = browser.tool('graph_remove').tool;
    expect(execute).toBeTypeOf('function');
    expect(remove).toMatchObject({
      name: 'graph_remove',
      title: expect.any(String) as string,
      description: expect.any(String) as string,
      inputSchema: { type: 'object' },
      annotations: { readOnlyHint: false, consequentialHint: true, untrustedContentHint: false },
    });
    expect(browser.tool('graph_describe').tool['annotations']).toEqual({
      readOnlyHint: true,
      consequentialHint: false,
      untrustedContentHint: true,
    });
    // What an agent gets is the answer of the flow, with the result of the command in it.
    expect(browser.tool('app_save').tool).toMatchObject({
      outputSchema: { properties: { ok: { type: 'boolean' }, result: { type: 'string' } }, required: ['ok'] },
    });
    expect(browser.tool('app_save').tool).not.toHaveProperty('title');
  });

  it('finds the API where Chrome had it before version 152', async () => {
    const browser = new Browser();
    put(navigator, 'modelContext', browser);
    await openPage();
    expect(browser.names()).toEqual(names);
  });

  it('says the same in the words of the draft', async () => {
    const browser = new Browser();
    put(window, 'toolManager', browser);
    // The draft keeps this object for finding tools; it cannot register one.
    put(document, 'modelContext', {});
    await openPage({ expose: ['graph.remove', 'app.save', 'graph.describe'] });
    const inWords = (name: string) => browser.tool(name).tool['naturalLanguageProperties'];
    expect(Object.keys(browser.tool('graph_remove').tool).sort()).toEqual([
      'execute',
      'name',
      'naturalLanguageProperties',
    ]);
    expect(inWords('graph_remove')).toMatchObject({
      title: expect.any(String) as string,
      description: expect.any(String) as string,
      inputSchema: { type: 'object' },
      outputSchema: { type: 'object' },
      annotations: { effectHint: 'consequential', outputTrustHint: 'trusted' },
    });
    expect(inWords('graph_describe')).toMatchObject({
      annotations: { effectHint: 'none', outputTrustHint: 'untrusted' },
    });
    expect(inWords('app_save')).toMatchObject({ annotations: { effectHint: 'modifies' } });
    expect(await browser.tool('app_save').tool.execute({}, { signal: new AbortController().signal })).toEqual({
      ok: true,
      result: 'saved',
    });
  });
});

describe('who sees the tools', () => {
  it('is the origin of the page only, unless the application names another', async () => {
    const browser = inChrome();
    await openPage();
    for (const { options } of browser.seen) expect(Object.keys(options)).toEqual(['signal']);
  });

  it('are the origins the application names, in both shapes', async () => {
    const exposedTo = ['https://agent.example'];
    const chrome = inChrome();
    const { page } = await openPage({ webMcp: { exposedTo } });
    expect(chrome.seen).toHaveLength(3);
    for (const { options } of chrome.seen) expect(options['exposedTo']).toEqual(exposedTo);

    page.left.set(false);
    Reflect.deleteProperty(document, 'modelContext');
    const draft = new Browser();
    put(window, 'toolManager', draft);
    page.left.set(true);
    await TestBed.createComponent(Diagrams).whenStable();
    for (const { options } of draft.seen) expect(options['exposedToOrigins']).toEqual(exposedTo);
    expect(draft.seen.length).toBeGreaterThan(0);
  });

  it('is decided by the nearest withWebMcp(), and a tool is registered once', async () => {
    const browser = inChrome();
    // The application names an origin. The editor inside has its own withWebMcp(), without one.
    await openPage({ webMcp: { exposedTo: ['https://agent.example'] }, right: 'prefix' });
    const right = browser.seen.filter(({ tool }) => tool.name.startsWith('right_'));
    expect(right.length).toBeGreaterThan(20);
    expect(new Set(right.map(({ tool }) => tool.name)).size).toBe(right.length);
    for (const { options } of right) expect(options).not.toHaveProperty('exposedTo');
  });
});

describe('the life of a tool', () => {
  it('follows whether the command can run', async () => {
    const browser = inChrome();
    const { settle, problems } = await openPage();
    canSave.set(false);
    await settle();
    expect(browser.names()).toEqual(['graph_addNodes', 'graph_remove']);
    canSave.set(true);
    await settle();
    expect(browser.names()).toEqual(names);
    // The others stayed where they were.
    expect(browser.seen.map(({ tool }) => tool.name).sort()).toEqual([...names, 'app_save'].sort());
    expect(problems()).toEqual([]);
  });

  it('follows a command that is added, replaced and removed', async () => {
    const browser = inChrome();
    const { flow, settle } = await openPage({ expose: undefined as never });
    const before = browser.seen.length;
    const add = (description: string) =>
      flow.runtime.commands.register({
        id: 'app.tidy',
        execute: () => description,
        tool: { description, inputSchema: { type: 'object' } },
      });
    const removeFirst = add('Tidies.');
    await settle();
    const removeSecond = add('Tidies more.');
    await settle();
    expect(browser.tool('app_tidy').tool['description']).toBe('Tidies more.');
    // Nothing but this one was registered again.
    expect(browser.seen).toHaveLength(before + 2);
    removeSecond();
    removeFirst();
    await settle();
    expect(browser.names()).not.toContain('app_tidy');
  });

  it('ends with the flow, and begins again with the next one', async () => {
    const browser = inChrome();
    const { page, settle } = await openPage();
    page.left.set(false);
    await settle();
    expect(browser.names()).toEqual([]);
    page.left.set(true);
    await settle();
    expect(browser.names()).toEqual(names);
  });

  it('ends quietly when the flow goes before the browser has answered', async () => {
    const browser = inChrome();
    TestBed.configureTestingModule({ providers: agentProviders() });
    const fixture = TestBed.createComponent(Diagrams);
    TestBed.tick();
    expect(browser.seen).toHaveLength(3);
    fixture.destroy();
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve));
    expect(browser.names()).toEqual([]);
    expect(fixture.componentInstance.problems).toEqual([]);
  });

  it('begins when WebMCP comes to the page later, with the next change of the catalogue', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { settle } = await openPage();
    const browser = inChrome();
    canSave.set(false);
    await settle();
    expect(browser.names()).toEqual(['graph_addNodes', 'graph_remove']);
  });
});

describe('a call of the browser', () => {
  it('goes to the flow, and a refusal is a value with a code and a message', async () => {
    const browser = inChrome();
    const { nodes } = await openPage();
    const { signal } = new AbortController();
    const call = (name: string, input: unknown) => browser.tool(name).tool.execute(input, { signal });
    const add = [{ id: 'c', data: { label: 'New' } }];
    expect(await call('graph_addNodes', { nodes: add })).toMatchObject({ ok: true });
    expect(nodes()).toEqual(['a', 'b', 'c']);
    expect(await call('graph_remove', { nodes: 5 })).toMatchObject({
      ok: false,
      error: { code: 'invalid-input', message: expect.any(String) as string },
    });
    // A browser that passes no options, as Chrome before version 153.
    expect(await browser.tool('graph_remove').tool.execute({ nodes: ['c'] })).toMatchObject({ ok: true });
    expect(nodes()).toEqual(['a', 'b']);
  });

  it('runs in the injection context of the flow, and after its end it is only refused', async () => {
    const browser = inChrome();
    const WHO = new InjectionToken<string>('who', { providedIn: 'root', factory: () => 'the flow' });
    const { flow, page, settle } = await openPage();
    const { tools } = flow.runtime;
    const call = tools.call.bind(tools);
    const contexts: string[] = [];
    tools.call = (...input) => {
      try {
        contexts.push(inject(WHO));
      } catch {
        contexts.push('none');
      }
      return call(...input);
    };
    const { execute } = browser.tool('app_save').tool;
    expect(await execute({})).toEqual({ ok: true, result: 'saved' });
    page.left.set(false);
    await settle();
    expect(await execute({})).toMatchObject({ ok: false, error: { code: 'unavailable' } });
    expect(contexts).toEqual(['the flow', 'none']);
  });
});

describe('names', () => {
  it('that two flows share stay with the first one, and both are named', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const browser = inChrome();
    const { nodes, page, problems, settle } = await openPage({ right: true });
    expect(browser.names()).toEqual(names);
    expect(problems()).toHaveLength(1);
    expect(problems()[0]).toMatch(
      /^webmcp-refused: .*of the flow "right": graph_addNodes, graph_remove, app_save\. It says: "Duplicate tool name"\. The flow "left" has registered it\. .*prefix/,
    );
    expect(warn).toHaveBeenCalledTimes(1);
    await browser.tool('graph_remove').tool.execute({ nodes: ['a'] });
    expect(nodes()).toEqual(['b']);

    // The second one gets a name that is free again as soon as its own tools change.
    page.left.set(false);
    canSave.set(false);
    await settle();
    expect(browser.names()).toEqual(['graph_addNodes', 'graph_remove']);
  });

  it('are two distinct sets with a prefix', async () => {
    const browser = inChrome();
    const { problems } = await openPage({ right: 'prefix' });
    const right = browser.names().filter((name) => name.startsWith('right_'));
    expect(right).toContain('right_graph_remove');
    expect(browser.names().filter((name) => !right.includes(name))).toEqual(names);
    expect(problems()).toEqual([]);
  });

  it('that something else on the page has are reported with the words of the browser', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const browser = inChrome();
    const own = { name: 'app_save', execute: () => Promise.reject(new Error('unused')) };
    await browser.registerTool(own, { signal: new AbortController().signal });
    const { problems } = await openPage();
    expect(browser.tool('app_save').tool).toBe(own);
    expect(browser.names()).toEqual(names);
    expect(problems()).toEqual([
      'webmcp-refused: The browser did not take these tools of the flow "left": app_save. It says: "Duplicate tool name".',
    ]);
  });

  it('the draft does not allow never reach the browser', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const browser = inChrome();
    const { problems } = await openPage({ prefix: 'my diagram ' });
    expect(browser.seen).toEqual([]);
    expect(problems()).toHaveLength(3);
    for (const problem of problems()) expect(problem).toMatch(/^invalid-tool: .*is not offered to agents/);
  });

  it('above the length Chrome recommends are registered, and development mode warns once', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const browser = inChrome();
    const { problems, settle } = await openPage({ prefix: 'the_second_diagram_of_' });
    expect(browser.tools.size).toBe(3);
    canSave.set(false);
    await settle();
    canSave.set(true);
    await settle();
    expect(problems()).toEqual([
      'long-tool-name: Chrome recommends at most 30 characters for the name of a tool. These have more: the_second_diagram_of_graph_addNodes, the_second_diagram_of_graph_remove.',
    ]);
  });
});

describe('a refusal of the browser that is no error object', () => {
  it('is reported as it is', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    // eslint-disable-next-line @typescript-eslint/prefer-promise-reject-errors -- a page may put anything there
    put(document, 'modelContext', { registerTool: () => Promise.reject('Not today.') });
    const { problems } = await openPage({ expose: ['app.save'] });
    expect(problems()).toEqual([
      'webmcp-refused: The browser did not take these tools of the flow "left": app_save. It says: "Not today.".',
    ]);
  });
});

describe('without WebMCP', () => {
  it('the page works, and development mode says it once for the page', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { flow, nodes, page, problems, settle } = await openPage({ right: true });
    expect(nodes()).toEqual(['a', 'b']);
    expect(await flow.runtime.tools.call('app_save', {})).toEqual({ ok: true, result: 'saved' });
    canSave.set(false);
    page.left.set(false);
    await settle();
    page.left.set(true);
    await settle();
    expect(problems()).toEqual([expect.stringMatching(/^webmcp-unavailable: WebMCP is not available/)]);
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it('production says nothing', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    vi.stubGlobal('ngDevMode', false);
    TestBed.configureTestingModule({ providers: agentProviders() });
    const fixture = TestBed.createComponent(Diagrams);
    await fixture.whenStable();
    expect(warn).not.toHaveBeenCalled();
    expect(fixture.componentInstance.problems).toEqual([]);
  });

  it('a server registers nothing, reads nothing of a browser and says nothing', async () => {
    const written = (['log', 'warn', 'error', 'info'] as const).map((method) =>
      vi.spyOn(console, method).mockImplementation(() => undefined),
    );
    const register = vi.fn(() => Promise.resolve());
    const available = vi.fn(() => true);
    const providers = [{ provide: WEB_MCP_BINDING, useValue: { available, register } }];
    // `renderOnServer` fails on every global of the browser that is read. First with the binding of the library.
    expect(await renderOnServer(Diagrams, agentProviders())).toContain('wlflow');
    expect(await renderOnServer(Diagrams, agentProviders({ providers }))).toContain('wlflow');
    expect(available).not.toHaveBeenCalled();
    expect(register).not.toHaveBeenCalled();
    const lines = written.flatMap(({ mock }) => mock.calls.map(String));
    expect(new Set(lines)).toEqual(new Set(['Angular is running in development mode.']));
  });
});
