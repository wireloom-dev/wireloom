import {
  DestroyRef,
  InjectionToken,
  Injector,
  afterRenderEffect,
  inject,
  runInInjectionContext,
  untracked,
  type Signal,
} from '@angular/core';
import type { JsonSchema } from '@wireloom/kernel';
import { FlowDiagnostics, FlowTools, injectFlow, shallowEqual, type FlowTool } from '@wireloom/primitives';
import { WEB_MCP_BINDING } from './web-mcp-binding';
import { WEB_MCP_OPTIONS } from './web-mcp-options';

/** Set by Angular: `false` in a production build, where everything behind it is left out. */
declare const ngDevMode: unknown;

/** The length of a name that Chrome recommends. The draft allows 128 characters, `FlowTools` 64. */
const recommendedNameLength = 30;

/** What the flows of a page know about each other. */
interface Page {
  /** The flows whose tools are registered, by their tools. The adapter may be provided on several levels. */
  readonly flows: Set<FlowTools>;
  /** The id of the flow that has registered a name. */
  readonly owners: Map<string, Signal<string>>;
  /** Whether somebody has been told that there is no WebMCP. */
  told: boolean;
}

const PAGE = new InjectionToken<Page>('wireloom WebMCP page', {
  providedIn: 'root',
  factory: () => ({ flows: new Set(), owners: new Map(), told: false }),
});

/** A tool that is registered, or on its way. */
interface Registration {
  readonly tool: FlowTool;
  readonly end: AbortController;
}

/** What `call()` answers with, around the schema of the result. */
const answerSchema = (result: JsonSchema = {}): JsonSchema => ({
  type: 'object',
  properties: {
    ok: { type: 'boolean' },
    result,
    error: {
      type: 'object',
      properties: { code: { type: 'string' }, message: { type: 'string' }, issues: { type: 'array' } },
    },
  },
  required: ['ok'],
});

/** Keeps the tools of a flow registered with the browser. Runs when the flow starts, in its injection context. */
export function registerTools(): void {
  const tools = inject(FlowTools);
  const page = inject(PAGE);
  if (page.flows.has(tools)) return;
  page.flows.add(tools);

  const injector = inject(Injector);
  const destroyRef = inject(DestroyRef);
  const diagnostics = inject(FlowDiagnostics);
  const binding = inject(WEB_MCP_BINDING);
  const { exposedTo = [] } = inject(WEB_MCP_OPTIONS);
  const { id } = injectFlow();
  const registered = new Map<string, Registration>();
  const longNames = new Set<string>();

  const remove = (name: string, { end }: Registration): void => {
    registered.delete(name);
    if (page.owners.get(name) === id) page.owners.delete(name);
    end.abort();
  };

  /** Returns why the browser did not take the tool, or nothing. */
  const add = async (tool: FlowTool): Promise<string | undefined> => {
    const { name } = tool;
    const registration = { tool, end: new AbortController() };
    const { signal } = registration.end;
    registered.set(name, registration);
    if (!page.owners.has(name)) page.owners.set(name, id);
    try {
      await binding.register(
        {
          ...tool,
          outputSchema: answerSchema(tool.outputSchema),
          // The signal of the registration is not passed on: a tool that makes itself unavailable, as a delete
          // does, still answers. `FlowTools` ends the call when the flow ends.
          execute: (input, callSignal) => {
            const call = () => tools.call(name, input, callSignal && { signal: callSignal });
            // The browser may start a call it had in its queue when the flow ended.
            return destroyRef.destroyed ? call() : runInInjectionContext(injector, call);
          },
        },
        { signal, exposedTo },
      );
      return undefined;
    } catch (error) {
      if (signal.aborted) return undefined;
      const owner = page.owners.get(name);
      // Out of the list, so the next change of the catalogue tries again.
      remove(name, registration);
      const reason = `It says: "${error instanceof Error ? error.message : String(error)}".`;
      return owner && owner !== id
        ? `${reason} The flow "${untracked(owner)}" has registered it. Give each flow a prefix: withAgentTools({ prefix }).`
        : reason;
    }
  };

  const update = (tools: readonly FlowTool[]): void => {
    if (!binding.available()) {
      if (ngDevMode && !page.told) {
        page.told = true;
        diagnostics.report(
          'webmcp-unavailable',
          'WebMCP is not available, so no tool is registered. It needs a browser that has it, and https or localhost.',
        );
      }
      return;
    }
    const next = new Map(tools.map((tool) => [tool.name, tool]));
    for (const [name, registration] of registered) {
      const tool = next.get(name);
      // The catalogue makes its entries anew when a command comes or goes.
      if (shallowEqual(tool, registration.tool)) next.delete(name);
      else remove(name, registration);
    }
    if (ngDevMode) {
      const long = [...next.keys()].filter((name) => name.length > recommendedNameLength && !longNames.has(name));
      for (const name of long) longNames.add(name);
      if (long.length > 0) {
        diagnostics.report(
          'long-tool-name',
          `Chrome recommends at most ${String(recommendedNameLength)} characters for the name of a tool. These have more: ${long.join(', ')}.`,
        );
      }
    }
    const refused = new Map<string, string[]>();
    const adding = [...next.values()].map(async (tool) => {
      const reason = await add(tool);
      if (reason !== undefined) refused.set(reason, [...(refused.get(reason) ?? []), tool.name]);
    });
    void Promise.all(adding).then(() => {
      for (const [reason, names] of refused) {
        diagnostics.report(
          'webmcp-refused',
          `The browser did not take these tools of the flow "${untracked(id)}": ${names.join(', ')}. ${reason}`,
        );
      }
    });
  };

  // Never on the server, and in the browser after the first render.
  afterRenderEffect(() => {
    const list = tools.tools();
    untracked(() => {
      update(list);
    });
  });
  destroyRef.onDestroy(() => {
    page.flows.delete(tools);
    for (const [name, registration] of registered) remove(name, registration);
  });
}
