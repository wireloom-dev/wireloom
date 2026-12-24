import { Component, Injector, viewChild, type Provider } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { validateSchema, type JsonSchema } from '@wireloom/kernel';
import {
  FlowCommands,
  FlowDiagnostics,
  WlFlow,
  provideFlowCommand,
  provideWireloom,
  type FlowCommand,
  type ToolMetadata,
} from '@wireloom/primitives';
import { createFlowInjector, fake } from '../src/lib/testing-internal';
import { builtInTools } from './built-in-tools';
import { AGENT_TOOL_OPTIONS, injectFlowTools, withAgentTools } from './public-api';

const command = (id: string, answer: unknown = id): FlowCommand => ({ id, execute: () => answer });

/** A flow with agent tools. */
function setup(...providers: Provider[]) {
  const problems: string[] = [];
  const injector = createFlowInjector(provideWireloom(withAgentTools()), ...providers, {
    provide: FlowDiagnostics,
    useValue: fake(FlowDiagnostics, {
      report: (code, message) => void problems.push(`${code}: ${message}`),
      log: () => undefined,
    }),
  });
  const commands = injector.get(FlowCommands);
  const find = (id: string) => commands.list().find((entry) => entry.id === id);
  return { commands, find, problems };
}

describe('withAgentTools()', () => {
  it('keeps its options, and the nearest one wins', () => {
    const app = Injector.create({ providers: provideWireloom(withAgentTools({ prefix: 'a_' })) });
    expect(app.get(AGENT_TOOL_OPTIONS)).toEqual({ prefix: 'a_' });
    const component = Injector.create({ parent: app, providers: provideWireloom(withAgentTools()) });
    expect(component.get(AGENT_TOOL_OPTIONS)).toEqual({});
  });
});

describe('injectFlowTools()', () => {
  @Component({ selector: 'app-inside', template: '' })
  class Inside {
    readonly tools = injectFlowTools();
  }
  @Component({ imports: [Inside, WlFlow], template: '<div wlFlow><app-inside /></div>' })
  class Page {
    readonly inside = viewChild.required(Inside);
  }

  it.each([
    ['with', [provideWireloom(withAgentTools())]],
    ['without', []],
  ])('is the catalogue of the flow around it, %s agent tools', async (_, providers) => {
    TestBed.configureTestingModule({ providers });
    const { tools } = TestBed.createComponent(Page).componentInstance.inside();
    // The stub of WP-195 has no tools yet.
    expect(tools.tools()).toEqual([]);
    expect(await tools.call('graph_describe', {})).toMatchObject({ ok: false, error: { code: 'unknown-tool' } });
  });

  it('needs a flow around the caller', () => {
    expect(() => TestBed.runInInjectionContext(injectFlowTools)).toThrow('wl-flow-provider');
  });
});

describe('the commands of the library', () => {
  it('all have an entry in the table, and the table has no other', () => {
    const ids = setup()
      .commands.list()
      .map(({ id }) => id);
    expect([...builtInTools.keys()].sort()).toEqual([...ids].sort());
  });

  it.each([...builtInTools.keys()])('%s is described for an agent', (id) => {
    const { find, problems } = setup();
    const { title, tool } = find(id) ?? {};
    expect(title).toBeTruthy();
    expect(tool?.title).toBe(title);
    expect(tool?.description.length).toBeGreaterThan(80);
    expect(tool?.inputSchema.type).toBe('object');
    expect(validateSchema(tool?.inputSchema ?? {})).toEqual([]);
    expect(validateSchema(tool?.outputSchema ?? {})).toEqual([]);
    expect(problems).toEqual([]);
    // These two ask first.
    if (id === 'selection.delete' || id === 'flow.setInteractive') return;
    expect(tool).toMatchObject({ readOnly: false, consequential: false, untrustedContent: false });
  });

  it('ask before they delete, and before they unlock', () => {
    const { find } = setup();
    const flags = { readOnly: false, untrustedContent: false };
    expect(find('selection.delete')?.tool).toMatchObject({ ...flags, consequential: true });
    const { tool } = find('flow.setInteractive') ?? {};
    expect(tool).toMatchObject(flags);
    const { consequential } = tool ?? {};
    if (typeof consequential !== 'function') throw new Error('It depends on the input.');
    expect([consequential({ interactive: true }), consequential({ interactive: false })]).toEqual([true, false]);
  });

  it('do what they do without agent tools', () => {
    const { commands } = setup();
    expect(commands.canExecute('selection.clear')()).toBe(false);
    expect(commands.execute('viewport.panBy', { x: 5, y: 0 })).toBe(true);
  });

  it('do not lend their texts to a command that replaces one', () => {
    const { find } = setup(provideFlowCommand(command('viewport.zoomIn')));
    expect(find('viewport.zoomIn')).toEqual({ id: 'viewport.zoomIn', execute: expect.any(Function) as unknown });
  });
});

describe('the metadata of an application command', () => {
  const tool = (metadata: Partial<ToolMetadata> = {}): ToolMetadata => ({
    description: 'Does something.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    ...metadata,
  });
  const cyclic: { type: 'object'; items?: unknown } = { type: 'object' };
  cyclic.items = cyclic;

  it('are kept for FlowTools', () => {
    const metadata = tool({
      inputSchema: {
        type: 'object',
        properties: { ids: { type: 'array', items: { type: 'string' } }, at: { anyOf: [{ type: 'null' }] } },
        additionalProperties: { oneOf: [{ const: 1 }] },
      },
      outputSchema: { type: 'string' },
    });
    const { commands, problems } = setup(provideFlowCommand({ ...command('app.save'), tool: metadata }));
    expect(commands.list().find(({ id }) => id === 'app.save')?.tool).toBe(metadata);
    expect(problems).toEqual([]);
  });

  it.each<[string, string, ToolMetadata]>([
    ['an id with other characters', 'app save', tool()],
    ['a long id', `app.${'a'.repeat(61)}`, tool()],
    ['no description', 'app.a', tool({ description: ' ' })],
    ['a description that is no text', 'app.a', tool({ description: 1 as unknown as string })],
    ['no schema', 'app.a', tool({ inputSchema: undefined as unknown as JsonSchema })],
    ['a schema of something else', 'app.a', tool({ inputSchema: { type: 'string' } })],
    ['a keyword nobody checks', 'app.a', tool({ inputSchema: { type: 'object', pattern: 'a' } as JsonSchema })],
    [
      'a keyword nobody checks, further in',
      'app.a',
      tool({ inputSchema: { type: 'object', properties: { a: { anyOf: [{ format: 'uri' } as JsonSchema] } } } }),
    ],
    ['properties that are a list', 'app.a', tool({ inputSchema: { type: 'object', properties: [] as never } })],
    ['alternatives that are no list', 'app.a', tool({ inputSchema: { type: 'object', oneOf: {} as never } })],
    ['a schema that contains itself', 'app.a', tool({ inputSchema: cyclic as JsonSchema })],
    ['a wrong schema of the result', 'app.a', tool({ outputSchema: { $ref: '#' } as JsonSchema })],
  ])('with %s are reported and left out; people keep the command', (_, id, metadata) => {
    const { commands, problems } = setup(provideFlowCommand({ ...command(id), tool: metadata }));
    expect(problems).toEqual([expect.stringMatching(/^invalid-tool: .*not offered to agents/)]);
    const kept = commands.list().find((entry) => entry.id === id);
    expect(kept).toBeDefined();
    expect(kept?.tool).toBeUndefined();
    expect(commands.execute(id)).toBe(id);
  });

  it('is kept from agents when it is wrong in production too, and nobody is told', () => {
    vi.stubGlobal('ngDevMode', false);
    try {
      const { commands, find, problems } = setup();
      const wrong = { description: '', inputSchema: {} };
      commands.register({ ...command('app.a'), title: 'A', canExecute: () => false, tool: wrong });
      expect(find('app.a')).toMatchObject({ id: 'app.a', title: 'A' });
      expect(find('app.a')?.tool).toBeUndefined();
      expect(commands.canExecute('app.a')()).toBe(false);
      expect(problems).toEqual([]);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
