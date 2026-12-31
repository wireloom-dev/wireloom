import { DestroyRef, computed, inject, signal, untracked, type Signal } from '@angular/core';
import type { CanvasPart, PartInputs } from '@wireloom/core';
import {
  defaultAriaLabelConfig,
  fullLookIssues,
  lookIssues,
  mergeLooks,
  validateInput,
  type Edge,
  type FlowToolIssue,
} from '@wireloom/kernel';
import {
  EdgeLayer,
  EdgesState,
  FlowOptions,
  shallowEqual,
  toDeclarations,
  type EdgeRendererChoice,
  type EdgeRendererName,
  type FlowOptionName,
  type FlowOptionValues,
  type SkippedElement,
} from '@wireloom/primitives';
import {
  AGENT_CODE,
  AGENT_TOOL_OPTIONS,
  injectTypeIssues,
  type AgentFunction,
  type AgentFunctions,
} from '@wireloom/primitives/agent-tools';
import type { AgentSettings, AgentSettingsChange, AgentSettingsResult, CurrentSettings } from './agent-settings';
import { functionOptions, isCode, isColor, maxBackgrounds, partFields, settingRules } from './setting-schemas';

type Values = Readonly<Record<string, unknown>>;

/** What was set of one part. */
interface PartChange {
  readonly part: CanvasPart;
  /** The id of a background. */
  readonly id?: string;
  readonly fields: Values;
  /** Whether the application had no such part when it was set, so that it has to be added. */
  readonly isNew: boolean;
}

/** A part that is on the page. */
interface MountedPart {
  readonly part: CanvasPart;
  readonly id: () => string;
  readonly isAdded: boolean;
  readonly values: Readonly<Record<string, Signal<unknown>>>;
}

/** What tells the parts of a flow apart. */
const keyOf = (part: CanvasPart, id = ''): string => (part === 'background' ? `background:${id}` : part);

const groups = ['options', 'backgrounds', 'minimap', 'controls'] as const;

/** `border-color` is `borderColor`, so that one replaces the other. */
const camelCase = (style: object): object =>
  Object.fromEntries(
    Object.entries(style).map(([name, value]) => [
      name.startsWith('--') ? name : name.replace(/-([a-z])/g, (_, letter: string) => letter.toUpperCase()),
      value,
    ]),
  );

/** A later change on an earlier one. The styles in it are joined property by property. */
function joinLooks(before: Values, change: Values): Values {
  const joined: Record<string, unknown> = { ...before };
  for (const [name, value] of Object.entries(change)) {
    const isStyle = /style$/i.test(name) && value !== null;
    joined[name] = isStyle ? { ...(before[name] as object | undefined), ...camelCase(value as object) } : value;
  }
  return joined;
}

/** Only what is plain and what an agent may set, so that a function of the application is not shown to it. */
function pick(names: Iterable<string>, read: (name: string) => unknown): Values {
  const isPlain = (value: unknown): boolean =>
    value === null ||
    typeof value === 'string' ||
    typeof value === 'boolean' ||
    Number.isFinite(value) ||
    (typeof value === 'object' && Object.values(value).every((part) => part === undefined || isPlain(part)));
  return Object.fromEntries(
    Array.from(names, (name) => [name, read(name)] as const).filter(
      ([, value]) => value !== undefined && isPlain(value),
    ),
  );
}

/**
 * What has been set of one flow while it runs. It lies above the inputs: of the flow through `FlowOptions`, and of a
 * part through {@link mount}. A part the application does not have is in {@link added}.
 */
export class FlowSettings {
  private readonly flowOptions = inject(FlowOptions);
  private readonly typeIssues = injectTypeIssues();
  private readonly edgeLayer = inject(EdgeLayer);
  private readonly edges = inject(EdgesState);
  private readonly given = inject(AGENT_TOOL_OPTIONS, { optional: true }) ?? {};
  private readonly looksOf = this.given.access === 'full' ? fullLookIssues : lookIssues;
  private readonly compile = inject(AGENT_CODE, { optional: true });
  /** The functions an agent has written, by their code. */
  private readonly written = new Map<string, unknown>();
  private readonly rules = settingRules(this.given, this.compile !== null);
  private readonly optionNames = Object.keys(this.rules.options);
  /** The renderer of the application, while there is another one. */
  private ownRenderer: EdgeRendererName | undefined;

  /** What was asked for, and what an option is because of it. */
  private readonly options = signal<{ readonly asked: Values; readonly values: Values }>({ asked: {}, values: {} });
  private readonly parts = signal<ReadonlyMap<string, PartChange>>(new Map());
  private readonly mounted = signal<readonly MountedPart[]>([]);
  private disconnect: (() => void) | undefined;

  /** The keys of the parts that have to be added to the flow. */
  readonly added: Signal<readonly string[]> = computed(
    () => {
      const own = new Set(this.mounted().flatMap((each) => (each.isAdded ? [] : [keyOf(each.part, each.id())])));
      return [...this.parts()].flatMap(([key, { isNew, fields }]) =>
        isNew && fields['hidden'] !== true && !own.has(key) ? [key] : [],
      );
    },
    { equal: shallowEqual },
  );

  /** What was set, to save it. Given to {@link change} it does the same again. */
  readonly settings: Signal<AgentSettings> = computed(() => {
    const { asked } = this.options();
    const fields = (key: string): Values | undefined => this.parts().get(key)?.fields;
    const backgrounds = [...this.parts().values()].flatMap(({ part, id, fields }) =>
      part === 'background' ? [{ ...(id !== '' && { id }), ...fields }] : [],
    );
    const [minimap, controls] = [fields('minimap'), fields('controls')];
    return {
      ...(Object.keys(asked).length > 0 && { options: asked }),
      ...(backgrounds.length > 0 && { backgrounds }),
      ...(minimap && { minimap }),
      ...(controls && { controls }),
    };
  });

  /**
   * Gives a part of the flow the values that were set.
   *
   * @param part - which part it is
   * @param inputs - the part itself
   * @param isAdded - whether it is one of {@link added}
   */
  mount<Inputs extends object>(part: CanvasPart, inputs: Inputs, isAdded: boolean): PartInputs<Inputs> {
    const own = inputs as Readonly<Record<string, Signal<unknown> | undefined>>;
    const id = (): string => (part === 'background' ? ((own['id']?.() as string | undefined) ?? '') : '');
    const change = computed(() => this.parts().get(keyOf(part, id()))?.fields);
    const values: Record<string, Signal<unknown>> = { hidden: computed(() => change()?.['hidden'] === true) };
    for (const name of partFields(part)) {
      values[name] = computed(() => {
        const value = change()?.[name];
        return value === undefined ? own[name]?.() : (this.functionOf(name, value) ?? value);
      });
    }
    const mounted: MountedPart = { part, id, isAdded, values };
    // A part is made while the view around it is.
    untracked(() => {
      this.mounted.update((all) => [...all, mounted]);
    });
    inject(DestroyRef).onDestroy(() => {
      this.mounted.update((all) => all.filter((each) => each !== mounted));
    });
    return Object.assign(Object.create(inputs) as Inputs, values);
  }

  /** What is set at the moment, and by whom. */
  read(): CurrentSettings {
    const parts = this.mounted().map(({ part, id, values }) => ({
      part,
      view: { ...(id() !== '' && { id: id() }), ...pick(Object.keys(values), (name) => values[name]?.()) },
    }));
    const one = (wanted: CanvasPart): object | null => parts.find(({ part }) => part === wanted)?.view ?? null;
    const { options, ...rest } = this.settings();
    return {
      options: pick(this.optionNames, (name) => {
        if (name === 'edgeRenderer') return this.renderers()?.current();
        if (isFunction(name)) return this.options().asked[name];
        const value: unknown = this.flowOptions.get(name as FlowOptionName)();
        // Of the edges it has fields that are not the business of an agent.
        return name === 'defaultEdgeOptions'
          ? pick(
              Object.keys(this.rules.options['defaultEdgeOptions']?.properties ?? {}),
              (field) => (value as Values)[field],
            )
          : value;
      }),
      backgrounds: parts.flatMap(({ part, view }) => (part === 'background' ? [view] : [])),
      minimap: one('minimap'),
      controls: one('controls'),
      changed: [...Object.keys(options ?? {}), ...Object.keys(rest)],
    };
  }

  /**
   * Changes the settings, all of it or nothing.
   *
   * @param input - untrusted: it comes from an agent, or from where the application has saved it
   */
  change(input: AgentSettingsChange): AgentSettingsResult {
    const checked = validateInput(this.rules.schema, input);
    if (!checked.ok) return refused(checked.issues);
    const { reset = [], options = {}, backgrounds = [], minimap, controls } = checked.value as AgentSettingsChange;

    const before = [untracked(this.options), untracked(this.parts)] as const;
    const renderer = untracked(() => this.renderers()?.current());
    const { ownRenderer } = this;
    const issues = [
      ...reset.flatMap((name) =>
        [...groups, 'all', ...this.optionNames].includes(name)
          ? []
          : [{ path: '/reset', message: `has no setting "${name}"` }],
      ),
      ...this.optionIssues(options),
      ...this.codeIssues(options, '/options'),
      ...this.codeIssues(minimap, '/minimap'),
      ...backgrounds.flatMap((each, index) => [
        ...this.colorIssues(each, `/backgrounds/${String(index)}`),
        // It becomes a part of the id of an element, and of an address that names it.
        ...(/^[\w-]*$/.test(each.id ?? '')
          ? []
          : [{ path: `/backgrounds/${String(index)}/id`, message: 'may hold only letters, digits, _ and -' }]),
      ]),
      ...this.colorIssues(minimap, '/minimap'),
    ];
    if (issues.length > 0) return refused(issues);

    this.reset(reset);
    this.setOptions(options);
    for (const { id = this.firstBackground(), ...fields } of backgrounds) this.setPart('background', fields, id);
    if (minimap) this.setPart('minimap', { ...minimap });
    if (controls) this.setPart('controls', { ...controls });

    // What depends on what was there before is known only now.
    const { minZoom, maxZoom } = this.zooms();
    const count = [...untracked(this.parts).values()].filter(({ part }) => part === 'background').length;
    const wrong = [
      ...(minZoom > maxZoom
        ? [{ path: '/options/minZoom', message: `is ${String(minZoom)}, above maxZoom, ${String(maxZoom)}` }]
        : []),
      ...(count > maxBackgrounds
        ? [{ path: '/backgrounds', message: `there may be at most ${String(maxBackgrounds)}` }]
        : []),
    ];
    if (wrong.length > 0) {
      this.options.set(before[0]);
      this.parts.set(before[1]);
      if (renderer) this.renderers()?.current.set(renderer);
      this.ownRenderer = ownRenderer;
      return refused(wrong);
    }
    // The lock button writes above the inputs, so this has to as well.
    this.flowOptions.setInteractivity(options);
    return {
      changed: [
        ...new Set([
          ...reset,
          ...Object.keys(options),
          ...(backgrounds.length > 0 ? ['backgrounds'] : []),
          ...(minimap ? ['minimap'] : []),
          ...(controls ? ['controls'] : []),
        ]),
      ],
      skipped: [],
    };
  }

  /** Forgets everything. The next flow in the same provider starts as the application has it. */
  end(): void {
    this.options.set({ asked: {}, values: {} });
    this.parts.set(new Map());
    this.disconnect?.();
    this.disconnect = undefined;
  }

  private zooms(): { minZoom: number; maxZoom: number } {
    return untracked(() => ({
      minZoom: this.flowOptions.get('minZoom')(),
      maxZoom: this.flowOptions.get('maxZoom')(),
    }));
  }

  private optionIssues(options: Values): FlowToolIssue[] {
    const at = (path: string) => (issue: FlowToolIssue) => ({ ...issue, path: `/options/${path}${issue.path}` });
    const edge = options['defaultEdgeOptions'] as object | undefined;
    /** The fields of the line that are fields of an edge. */
    const line = {
      connectionLineStyle: 'style',
      connectionLineContainerStyle: 'style',
      connectionLineMarkerStart: 'markerStart',
      connectionLineMarkerEnd: 'markerEnd',
    } as const;
    const renderer = options['edgeRenderer'] as EdgeRendererName | undefined;
    const installed = this.renderers()?.available ?? ['svg'];
    const texts = Object.keys((options['ariaLabelConfig'] as object | undefined) ?? {});
    return [
      ...this.colorIssues(options, '/options'),
      ...(edge ? [...this.looksOf('edge', edge), ...this.typeIssues('edges', edge)].map(at('defaultEdgeOptions')) : []),
      ...Object.entries(line).flatMap(([name, field]) =>
        this.looksOf('edge', { [field]: options[name] }).map(({ path, message }) =>
          at(name)({ path: path.replace(`/${field}`, ''), message }),
        ),
      ),
      ...(renderer && !installed.includes(renderer)
        ? [at('edgeRenderer')({ path: '', message: `can only be ${installed.join(' or ')} here` })]
        : []),
      ...texts
        .filter((name) => !name.startsWith('command.') && typeof Reflect.get(defaultAriaLabelConfig, name) !== 'string')
        .map((name) => at('ariaLabelConfig')({ path: `/${name}`, message: 'is not a text that can be set' })),
    ];
  }

  private reset(names: readonly string[]): void {
    if (names.includes('all')) names = groups;
    const isKept = (name: string): boolean => !names.includes('options') && !names.includes(name);
    const keep = (values: Values): Values =>
      Object.fromEntries(Object.entries(values).filter(([name]) => isKept(name)));
    this.options.update(({ asked, values }) => ({ asked: keep(asked), values: keep(values) }));
    if (this.ownRenderer && !isKept('edgeRenderer')) {
      this.renderers()?.current.set(this.ownRenderer);
      this.ownRenderer = undefined;
    }
    const groupOf = { background: 'backgrounds', minimap: 'minimap', controls: 'controls' } as const;
    this.parts.update((parts) => new Map([...parts].filter(([, { part }]) => !names.includes(groupOf[part]))));
  }

  private setOptions(change: Values): void {
    if (Object.keys(change).length === 0) return;
    // Above every input: `<wire-loom>` connects its own after the behaviours of the flow have run. It stays from
    // then on, because the one who goes also opens the lock.
    this.disconnect ??= this.flowOptions.connect(
      Object.fromEntries(
        this.optionNames
          .filter((name) => name !== 'edgeRenderer')
          .map((name) => [name, () => this.options().values[name]]),
      ),
    );
    const { asked, values } = untracked(this.options);
    const next = { asked: { ...asked, ...change }, values: { ...values, ...change } };

    for (const name of functionOptions) {
      const wanted = change[name];
      if (wanted !== undefined) next.values[name] = this.functionOf(name, wanted);
    }
    const { defaultEdgeOptions, connectionLineStyle, ariaLabelConfig, edgeRenderer } = change;
    if (ariaLabelConfig !== undefined) {
      const wanted = { ...(asked['ariaLabelConfig'] as object | undefined), ...(ariaLabelConfig as object) };
      next.asked['ariaLabelConfig'] = wanted;
      next.values['ariaLabelConfig'] = { ...this.ofApplication('ariaLabelConfig'), ...wanted };
    }
    // `null` is how an agent says none. An option without a value would be the one of the application again.
    const none = { connectionLineMarkerStart: '', connectionLineMarkerEnd: '', connectionLineContainerStyle: {} };
    for (const [name, value] of Object.entries(none)) if (change[name] === null) next.values[name] = value;
    const renderers = this.renderers();
    if (edgeRenderer !== undefined && renderers) {
      this.ownRenderer ??= untracked(renderers.current);
      renderers.current.set(edgeRenderer as EdgeRendererName);
    }
    if (defaultEdgeOptions !== undefined) {
      const wanted = joinLooks((asked['defaultEdgeOptions'] as Values | undefined) ?? {}, defaultEdgeOptions as Values);
      const base = this.ofApplication('defaultEdgeOptions');
      next.asked['defaultEdgeOptions'] = wanted;
      next.values['defaultEdgeOptions'] = { ...base, ...mergeLooks('edge', wanted, base as Edge, toDeclarations) };
    }
    if (connectionLineStyle !== undefined) {
      const style = asked['connectionLineStyle'];
      const { style: wanted } = joinLooks({ style }, { style: connectionLineStyle }) as Pick<Edge, 'style'>;
      const base = { style: this.ofApplication('connectionLineStyle') } as Edge;
      next.asked['connectionLineStyle'] = wanted;
      next.values['connectionLineStyle'] = mergeLooks('edge', { style: wanted }, base, toDeclarations).style ?? {};
    }
    this.options.set(next);
  }

  /** The value of an option without what was set here. */
  private ofApplication<Name extends FlowOptionName>(name: Name): FlowOptionValues[Name] {
    this.options.update(({ asked, values }) => ({ asked, values: { ...values, [name]: undefined } }));
    return untracked(this.flowOptions.get(name));
  }

  private setPart(part: CanvasPart, fields: Values, id = ''): void {
    const key = keyOf(part, id);
    const before = untracked(this.parts).get(key);
    const isThere = untracked(() =>
      this.mounted().some((each) => !each.isAdded && keyOf(each.part, each.id()) === key),
    );
    const change: PartChange = {
      part,
      ...(part === 'background' && { id }),
      fields: { ...before?.fields, ...fields },
      isNew: before?.isNew ?? !isThere,
    };
    this.parts.update((parts) => new Map(parts).set(key, change));
  }

  /** What can draw the edges of this flow. The layer knows the flow only once it has started. */
  private renderers(): EdgeRendererChoice | undefined {
    return this.edgeLayer.choiceOf?.(this.edges);
  }

  /** The function of the application an agent has named, or the one it has written. */
  private functionOf(setting: string, name: unknown): unknown {
    if (isCode(name)) return this.written.get(name.code);
    const named = this.given.functions?.[setting as keyof AgentFunctions] as
      Readonly<Record<string, AgentFunction<unknown>>> | undefined;
    return named && typeof name === 'string' && Object.hasOwn(named, name) ? named[name]?.run : undefined;
  }

  /** Makes the functions an agent has written, and says which are none. */
  private codeIssues(fields: object = {}, path: string): FlowToolIssue[] {
    return Object.entries(fields).flatMap(([name, value]) => {
      if (!isCode(value) || (path === '/options' && !isFunction(name))) return [];
      try {
        const made = this.compile?.(`return (${value.code}\n);`, [])();
        this.written.set(value.code, made);
        return typeof made === 'function' ? [] : [{ path: `${path}/${name}/code`, message: 'must be a function' }];
      } catch (error) {
        return [{ path: `${path}/${name}/code`, message: `is no JavaScript that can run here: ${String(error)}` }];
      }
    });
  }

  private colorIssues(fields: object = {}, path: string): FlowToolIssue[] {
    return Object.entries(fields).flatMap(([name, value]) =>
      isColor(name) && !isCode(value) && !this.functionOf(name, value)
        ? this.looksOf('node', { style: { background: value as unknown } }).map(({ message }) => ({
            path: `${path}/${name}`,
            message,
          }))
        : [],
    );
  }

  /** Who names no background means the one that is there. */
  private firstBackground(): string {
    return untracked(
      () =>
        this.mounted()
          .find(({ part }) => part === 'background')
          ?.id() ?? '',
    );
  }
}

/** Whether an option is a function, which an agent names. */
const isFunction = (name: string): boolean => functionOptions.some((option) => option === name);

const refused = (issues: readonly FlowToolIssue[]): AgentSettingsResult => ({
  changed: [],
  skipped: issues.map(({ path, message }): SkippedElement => ({ id: path, reason: message })),
});
