import {
  Component,
  InjectionToken,
  PLATFORM_ID,
  createComponent,
  createEnvironmentInjector,
  EnvironmentInjector,
  inject,
  runInInjectionContext,
  signal,
  type Provider,
} from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { CommittedTransaction, JsonSchema } from '@wireloom/kernel';
import { provideFlowCommand, provideWireloom, withCommands, withGuards } from '../../config';
import {
  EdgesState,
  FlowCommands,
  FlowDiagnostics,
  FlowEvents,
  FlowTransactions,
  NodesState,
  ViewportState,
} from '../../contracts';
import { WlFlow } from '../../flow';
import {
  FakeEdgesState,
  FakeNodesState,
  FakeViewportState,
  createFlowInjector,
  fake,
  render,
  renderOnServer,
  testNode,
} from '../../testing-internal';
import { FLOW_COMMANDS, FLOW_OVERRIDES } from '../../tokens';
import type { FlowCommand, ToolMetadata } from '../../types';
import { provideBuiltIn } from '../../utils/extensions';
import { whenReady } from '../../utils/maybe-promise';
import { injectFlowCommands } from './index';

const command = (id: string, answer: unknown = id): FlowCommand => ({ id, execute: () => answer });
/** The commands of the tests, and the one of this directory. The features of the library bring more. */
const ids = (commands: FlowCommands) =>
  commands
    .list()
    .map(({ id }) => id)
    .filter((id) => id.startsWith('app.') || id === 'flow.setInteractive');

function setup(...providers: Provider[]) {
  const problems: string[] = [];
  const log: unknown[][] = [];
  const injector = createFlowInjector(...providers, {
    provide: FlowDiagnostics,
    useValue: fake(FlowDiagnostics, {
      report: (code, message) => void problems.push(`${code}: ${message}`),
      log: (...entry) => void log.push(entry),
    }),
  });
  return { injector, commands: injector.get(FlowCommands), problems, log };
}

describe('commands', () => {
  it('run with their input and answer with their result', async () => {
    const { commands } = setup(
      provideWireloom(
        withCommands(
          { id: 'app.double', execute: ({ value }: { value: number }) => value * 2 },
          { id: 'app.later', execute: () => Promise.resolve('done') },
        ),
      ),
    );
    expect(commands.execute('app.double', { value: 21 })).toBe(42);
    await expect(commands.execute('app.later')).resolves.toBe('done');
  });

  it('are the service the inject function answers with', () => {
    const { injector, commands } = setup();
    expect(runInInjectionContext(injector, injectFlowCommands)).toBe(commands);
  });

  it('run in the injection context of the flow, and open transactions', () => {
    const { injector, commands } = setup(
      { provide: NodesState, useClass: FakeNodesState },
      { provide: EdgesState, useClass: FakeEdgesState },
      provideFlowCommand({
        id: 'app.add',
        canExecute: () => inject(NodesState).ids().length === 0,
        execute: () => {
          const nodes = inject(NodesState);
          inject(FlowTransactions).commit(
            { nodeChanges: [{ type: 'add', id: 'a', item: testNode('a', 0, 0) }] },
            { label: 'app.add' },
          );
          return nodes.ids();
        },
      }),
    );
    const heard: (string | undefined)[] = [];
    injector.get(FlowEvents).on('transaction', ({ meta }) => heard.push(meta.label));
    expect(commands.canExecute('app.add')()).toBe(true);
    expect(commands.execute('app.add')).toEqual(['a']);
    expect(commands.canExecute('app.add')()).toBe(false);
    expect(heard).toEqual(['app.add']);
  });

  it('pass an error on to the caller', () => {
    const { commands } = setup(
      provideFlowCommand({
        id: 'app.fail',
        execute: () => {
          throw new Error('no');
        },
      }),
    );
    expect(() => commands.execute('app.fail')).toThrow('no');
  });

  it('report an id nobody registered, and do nothing', () => {
    const { commands, problems } = setup();
    expect(commands.execute('app.missing')).toBeUndefined();
    expect(problems).toEqual([expect.stringContaining('unknown-command: There is no command "app.missing"')]);
  });

  it('say with one signal per id whether they can run, and do not run when they cannot', () => {
    const ready = signal(false);
    const run = vi.fn();
    const { commands, log, problems } = setup(
      provideFlowCommand({ id: 'app.go', canExecute: () => ready(), execute: run }),
    );
    const available = commands.canExecute('app.go');
    expect(commands.canExecute('app.go')).toBe(available);
    expect(available()).toBe(false);
    expect(commands.execute('app.go')).toBeUndefined();
    expect(run).not.toHaveBeenCalled();
    expect([log.length, problems]).toEqual([1, []]);
    ready.set(true);
    expect(available()).toBe(true);
    void commands.execute('app.go');
    expect(run).toHaveBeenCalledOnce();
  });

  it('come and go while the flow runs', () => {
    const { commands } = setup(provideFlowCommand(command('app.a', 'provided')));
    const available = commands.canExecute('app.b');
    expect(available()).toBe(false);
    const remove = commands.register(command('app.b'));
    const replace = commands.register(command('app.a', 'added'));
    expect(available()).toBe(true);
    expect(ids(commands)).toEqual(['flow.setInteractive', 'app.a', 'app.b']);
    expect(commands.execute('app.a')).toBe('added');
    replace();
    replace();
    remove();
    expect(available()).toBe(false);
    expect(commands.execute('app.a')).toBe('provided');
  });

  it('may be an object with functions of its class', () => {
    class Save implements FlowCommand {
      readonly id = 'app.save';
      readonly tool = { description: '', inputSchema: { type: 'object' } } as const;
      readonly #answer: string = 'saved';
      canExecute(): boolean {
        return this.#answer !== '';
      }
      execute(): string {
        return this.#answer;
      }
    }
    const { commands } = setup();
    commands.register(new Save());
    expect(commands.execute('app.save')).toBe('saved');
  });
});

describe('providers of commands', () => {
  const name = new InjectionToken<string>('name');

  it('add up from the application to the flow, and the nearest replaces the others', () => {
    let commands: FlowCommands | undefined;
    @Component({ selector: 'app-inside', template: '' })
    class Inside {
      constructor() {
        commands = inject(FlowCommands);
      }
    }
    @Component({
      selector: 'app-editor',
      imports: [Inside, WlFlow],
      template: '<div wlFlow><app-inside /></div>',
      providers: [
        { provide: name, useValue: 'component' },
        provideWireloom(
          withCommands(command('app.component'), { id: 'app.who', execute: () => inject(name) }),
          withCommands(command('flow.setInteractive', 'mine')),
        ),
      ],
    })
    class Editor {}
    TestBed.configureTestingModule({
      providers: [
        provideFlowCommand(command('app.application')),
        provideFlowCommand(command('app.who', 'application')),
      ],
    });
    const route = createEnvironmentInjector(
      [provideFlowCommand(command('app.route'))],
      TestBed.inject(EnvironmentInjector),
    );
    const editor = createComponent(Editor, { environmentInjector: route });
    editor.changeDetectorRef.detectChanges();

    expect(commands && ids(commands)).toEqual([
      'flow.setInteractive',
      'app.application',
      'app.who',
      'app.route',
      'app.component',
    ]);
    expect(commands?.execute('app.who')).toBe('component');
    expect(commands?.execute('flow.setInteractive', { interactive: true })).toBe('mine');
    editor.destroy();
  });

  it('let a feature of the library register one without knowing this implementation', () => {
    // What a `provide.ts` does. It needs the token and the type, nothing of state/commands.
    const feature = provideBuiltIn(FLOW_COMMANDS, () => command('viewport.zoomIn', 'library'));
    expect(setup(feature).commands.execute('viewport.zoomIn')).toBe('library');
    const replaced = setup(feature, provideFlowCommand(command('viewport.zoomIn', 'application')));
    expect(replaced.commands.execute('viewport.zoomIn')).toBe('application');
  });
});

describe('a button', () => {
  it('is disabled at the largest zoom without code of its own', async () => {
    const zoomIn: FlowCommand = {
      id: 'viewport.zoomIn',
      canExecute: () => inject(ViewportState).viewport().zoom < 2,
      execute: () => inject(ViewportState).zoomBy(2),
    };
    @Component({
      selector: 'app-toolbar',
      template: `<button [disabled]="!canZoomIn()" (click)="commands.execute('viewport.zoomIn')">+</button>`,
    })
    class Toolbar {
      readonly commands = injectFlowCommands();
      readonly canZoomIn = this.commands.canExecute('viewport.zoomIn');
    }
    @Component({ imports: [Toolbar, WlFlow], template: '<div wlFlow><app-toolbar /></div>' })
    class Page {}
    const { element, fixture } = await render(Page, [
      provideFlowCommand(zoomIn),
      { provide: FLOW_OVERRIDES, useValue: [{ provide: ViewportState, useClass: FakeViewportState }] },
    ]);
    const button = element('button') as HTMLButtonElement;
    expect(button.disabled).toBe(false);
    button.click();
    await fixture.whenStable();
    expect(button.disabled).toBe(true);
  });
});

describe('a key, a button and a test', () => {
  /** Deletes node `a`, as a feature does: asks the guard, then commits. */
  const remove: FlowCommand = {
    id: 'app.delete',
    execute: () => {
      const transactions = inject(FlowTransactions);
      const nodes = inject(NodesState).list();
      return whenReady(transactions.beforeDelete({ nodes: [...nodes], edges: [] }), (allowed) => {
        if (!allowed) return;
        transactions.commit(
          { nodeChanges: allowed.nodes.map(({ id }) => ({ type: 'remove', id })) },
          { origin: 'user', label: 'app.delete' },
        );
      });
    },
  };

  it('make the same transaction, past the same guards', async () => {
    const asked = vi.fn();
    const transactions: CommittedTransaction[] = [];
    @Component({ selector: 'app-inside', template: `<button (click)="commands.execute('app.delete')">delete</button>` })
    class Inside {
      readonly commands = injectFlowCommands();
      readonly nodes = inject(NodesState);
      readonly stop = inject(FlowEvents).on('transaction', (transaction) => transactions.push(transaction));
    }
    @Component({ imports: [Inside, WlFlow], template: '<div wlFlow deleteKeyCode="x"><app-inside /></div>' })
    class Page {}
    const { element, fixture } = await render(Page, [
      provideWireloom(
        withCommands({ ...remove, id: 'selection.delete' }, remove),
        withGuards({ beforeDelete: () => (asked(), true) }),
      ),
      {
        provide: FLOW_OVERRIDES,
        useValue: [
          { provide: NodesState, useClass: FakeNodesState },
          { provide: EdgesState, useClass: FakeEdgesState },
        ],
      },
    ]);
    const { commands, nodes } = fixture.debugElement.children[0]?.children[0]?.componentInstance as Inside;
    const ways = [
      () => document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'x', code: 'KeyX', bubbles: true })),
      () => {
        element('button').click();
      },
      () => commands.execute('app.delete'),
    ];
    for (const way of ways) {
      nodes.setNodes([testNode('a', 0, 0)]);
      way();
      await fixture.whenStable();
      expect(nodes.ids()).toEqual([]);
    }
    expect(asked).toHaveBeenCalledTimes(3);
    expect(transactions).toHaveLength(3);
    expect(transactions[1]).toEqual(transactions[0]);
    expect(transactions[2]).toEqual(transactions[0]);
  });
});

describe('tool metadata', () => {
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
});

describe('commands in production', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('say nothing, and still keep a wrong tool from agents', () => {
    const { commands, log, problems } = setup();
    vi.stubGlobal('ngDevMode', false);
    commands.register({ ...command('app.a'), canExecute: () => false, tool: { description: '', inputSchema: {} } });
    expect(commands.execute('app.a')).toBeUndefined();
    expect(commands.execute('app.missing')).toBeUndefined();
    expect(commands.list().at(-1)?.tool).toBeUndefined();
    expect([log, problems]).toEqual([[], []]);
  });
});

describe('commands on the server', () => {
  it('attach and schedule nothing', () => {
    TestBed.configureTestingModule({ providers: [{ provide: PLATFORM_ID, useValue: 'server' }] });
    const spies = [
      ...(['setTimeout', 'setInterval', 'queueMicrotask', 'requestAnimationFrame'] as const).map((name) =>
        vi.spyOn(globalThis, name),
      ),
      vi.spyOn(EventTarget.prototype, 'addEventListener'),
    ];
    const { commands } = setup(provideFlowCommand(command('app.a')));
    expect(commands.execute('app.a')).toBe('app.a');
    expect(commands.canExecute('app.a')()).toBe(true);
    for (const spy of spies) expect(spy).not.toHaveBeenCalled();
    vi.restoreAllMocks();
  });

  it('can be run while a page is rendered', async () => {
    @Component({ selector: 'app-answer', template: '{{ answer }} {{ available() }}' })
    class Answer {
      readonly commands = injectFlowCommands();
      readonly answer = this.commands.execute('app.a');
      readonly available = this.commands.canExecute('app.a');
    }
    @Component({ selector: 'app-served', imports: [Answer, WlFlow], template: '<div wlFlow><app-answer /></div>' })
    class Served {}
    expect(await renderOnServer(Served, [provideFlowCommand(command('app.a', 'served'))])).toContain('served true');
  });
});
