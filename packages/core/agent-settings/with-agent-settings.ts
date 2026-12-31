import {
  DestroyRef,
  EnvironmentInjector,
  Injector,
  afterNextRender,
  createComponent,
  inject,
  type Signal,
} from '@angular/core';
import { PART_INPUTS } from '@wireloom/core';
import type { JsonSchema } from '@wireloom/kernel';
import {
  FLOW_COMMANDS,
  injectFlowRuntime,
  provideExtension,
  provideFlowBehavior,
  withCommands,
  type FlowCommand,
  type WireloomFeature,
} from '@wireloom/primitives';
import { AGENT_CODE, AGENT_TOOL_OPTIONS, type AgentToolOptions } from '@wireloom/primitives/agent-tools';
import { AddedParts } from './added-parts';
import type { AgentSettings, AgentSettingsChange, AgentSettingsResult, CurrentSettings } from './agent-settings';
import { FlowSettings } from './flow-settings';
import { allowsMore, isCode, object, settingRules } from './setting-schemas';
import { FLOW_SETTINGS, findSettings, partInputs, setSettingsOf } from './settings-of';

declare module '@wireloom/primitives' {
  interface FlowCommandMap {
    /** What is set of the flow, its background, its minimap and its controls. */
    'flow.getSettings': { input: undefined; result: CurrentSettings };
    /** Sets options of the flow, and changes, adds or hides its background, minimap and controls. */
    'flow.setSettings': { input: AgentSettingsChange; result: AgentSettingsResult };
  }
}

function injectSettings(): FlowSettings {
  const settings = findSettings();
  if (!settings) {
    throw new Error('Wireloom: there are no agent settings here. Add withAgentSettings() to provideWireloom().');
  }
  return settings;
}

/** Runs once for each flow. */
function startSettings(): void {
  const { options, portals } = injectFlowRuntime();
  // Provided twice, once for the application and once for a component, it runs twice.
  if (findSettings()) return;
  const settings = new FlowSettings();
  setSettingsOf(options, settings);
  const destroyRef = inject(DestroyRef);
  const environmentInjector = inject(EnvironmentInjector);
  const injector = inject(Injector);
  destroyRef.onDestroy(() => {
    settings.end();
  });
  // Never on the server, and not before the hydration is done: the page has no place for these parts.
  afterNextRender(() => {
    const elementInjector = Injector.create({
      parent: injector,
      providers: [{ provide: FLOW_SETTINGS, useValue: settings }],
    });
    const parts = createComponent(AddedParts, { environmentInjector, elementInjector });
    const remove = portals.add('root', { template: parts.instance.template(), injector: elementInjector });
    destroyRef.onDestroy(() => {
      remove();
      parts.destroy();
    });
  });
}

const anything: JsonSchema = { type: 'object', additionalProperties: true };
const names: JsonSchema = { type: 'array', items: { type: 'string' } };

const getSettings: FlowCommand<undefined, CurrentSettings> = {
  id: 'flow.getSettings',
  title: 'Read the settings',
  execute: () => injectSettings().read(),
  tool: {
    description:
      'Returns how the canvas looks and behaves: the options, the backgrounds, the minimap and the controls, with the ' +
      'names flow_setSettings takes. null means that there is none. `changed` names what an agent has set.',
    inputSchema: object({}),
    outputSchema: {
      ...object({
        options: anything,
        backgrounds: { type: 'array', items: anything },
        minimap: { type: ['object', 'null'], additionalProperties: true },
        controls: { type: ['object', 'null'], additionalProperties: true },
        changed: names,
      }),
      required: ['options', 'backgrounds', 'minimap', 'controls', 'changed'],
    },
    readOnly: true,
    consequential: false,
    untrustedContent: false,
  },
};

/** Made for each application: what an agent may set depends on how much it is trusted. */
const setSettings = (
  options: AgentToolOptions,
  takesCode: boolean,
): FlowCommand<AgentSettingsChange, AgentSettingsResult> => ({
  id: 'flow.setSettings',
  title: 'Change the canvas',
  execute: (input) => injectSettings().change(input),
  tool: {
    description:
      'Changes how the canvas looks and behaves: its background and pattern, light or dark, the minimap, the controls, ' +
      'the grid, zooming, panning, selecting and connecting. A part that is missing is added; `hidden` hides one. Name ' +
      'only what changes. It changes no node and no edge: their looks are set with graph_updateNodes and ' +
      'graph_updateEdges. Undo does not take it back; `reset` does. All of it is done or nothing. The user may be asked ' +
      'first when it lets them do more, such as dragging nodes.',
    inputSchema: settingRules(options, takesCode).schema,
    outputSchema: {
      ...object({
        changed: names,
        skipped: { type: 'array', items: object({ id: { type: 'string' }, reason: { type: 'string' } }) },
      }),
      required: ['changed', 'skipped'],
    },
    readOnly: false,
    consequential: ({ options: wanted, minimap = {} }) => allowsMore(wanted) || Object.values(minimap).some(isCode),
    untrustedContent: false,
  },
});

/**
 * Lets an agent set up the canvas as an application does in its template: the background, the minimap, the controls,
 * light or dark, and the options of `<wire-loom>`. It adds the commands `flow.getSettings` and `flow.setSettings`; with
 * `withAgentTools()` they are tools.
 *
 * What an agent sets lies above the inputs of the template until it is reset. A part the application does not have is
 * added in the browser, after the first render.
 *
 * @example
 * ```ts
 * provideWireloom(withAgentTools(), withAgentSettings());
 * ```
 */
export function withAgentSettings(): WireloomFeature {
  return {
    providers: [
      { provide: PART_INPUTS, useValue: partInputs },
      ...withCommands(getSettings).providers,
      ...provideExtension(
        FLOW_COMMANDS,
        () =>
          setSettings(
            inject(AGENT_TOOL_OPTIONS, { optional: true }) ?? {},
            inject(AGENT_CODE, { optional: true }) !== null,
          ) as FlowCommand,
      ),
      ...provideFlowBehavior(startSettings),
    ],
  };
}

/** The settings of a flow, for the application. */
export interface AgentSettingsRef {
  /** What was set on top of the template. Plain data: save it, and give it to `change()` the next time. */
  readonly settings: Signal<AgentSettings>;
  /**
   * Changes the settings, as an agent does and by the same rules.
   *
   * @param change - what to set; the rest stays
   */
  change(change: AgentSettingsChange): AgentSettingsResult;
}

/**
 * What an agent has set of the flow the caller is inside, to save it, to restore it or to take it back.
 *
 * @throws when there is no flow around the caller, or no `withAgentSettings()`
 *
 * @example
 * ```ts
 * const canvas = injectAgentSettings();
 * effect(() => localStorage.setItem('canvas', JSON.stringify(canvas.settings())));
 * ```
 */
export function injectAgentSettings(): AgentSettingsRef {
  const settings = injectSettings();
  return { settings: settings.settings, change: (change) => settings.change(change) };
}
