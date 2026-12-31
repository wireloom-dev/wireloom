import { isPlatformBrowser } from '@angular/common';
import { PLATFORM_ID, inject } from '@angular/core';
import {
  injectFlow,
  injectFlowRuntime,
  withCommands,
  type FlowCommand,
  type FlowCommandInput,
  type FlowCommandResult,
  type WireloomFeature,
} from '@wireloom/primitives';
import { AGENT_CODE, type CompileAgentCode } from '@wireloom/primitives/agent-tools';

/*
 * An entry point of its own, so that an application that does not ask for it has nothing in it that runs a text as code,
 * and whoever reviews one finds the import.
 */

/** Options of `withAgentCode()`. */
export interface AgentCodeOptions {
  /**
   * Makes a function of the code. Replace it to run code somewhere safer, such as in a frame or an interpreter, or to
   * check it first.
   *
   * @default `new Function()`, so the code can do everything the page can
   */
  readonly compile?: CompileAgentCode;
}

const compileInPage: CompileAgentCode = (body, names) =>
  // eslint-disable-next-line no-new-func, @typescript-eslint/no-implied-eval -- the purpose of this entry point, which the application asks for (ADR-0039)
  new Function(...names, `"use strict";\n${body}`) as (...values: unknown[]) => unknown;

const compileOnServer: CompileAgentCode = () => {
  throw new Error('Code of an agent runs only in a browser, never on the server.');
};

const runCode: FlowCommand<FlowCommandInput<'flow.runCode'>, FlowCommandResult<'flow.runCode'>> = {
  id: 'flow.runCode',
  title: 'Run code',
  execute: async ({ code }) => {
    const compile = inject(AGENT_CODE);
    const [flow, runtime] = [injectFlow(), injectFlowRuntime()];
    try {
      const run = compile(`return (async () => {\n${code}\n})();`, ['flow', 'runtime']);
      const value = await run(flow, runtime);
      return value === undefined ? {} : { value };
    } catch (error) {
      return { error: String(error) };
    }
  },
  tool: {
    description:
      'Runs JavaScript in the page, for what no other tool can do. `code` is the body of an async function; `return` ' +
      'gives you plain data back. It has two parameters. `flow` is the API of the diagram: getNodes, setNodes, addNodes, ' +
      'updateNode, updateNodeData, getEdges, setEdges, addEdges, deleteElements, fitView, setViewport and more, as in ' +
      'React Flow. `runtime` has its services: `runtime.commands.execute(id, input)` runs a command. `error` in the ' +
      'result says what went wrong; what the code did before that stays. The user may be asked first.',
    inputSchema: {
      type: 'object',
      properties: { code: { type: 'string', minLength: 1, maxLength: 20_000 } },
      required: ['code'],
      additionalProperties: false,
    },
    outputSchema: {
      type: 'object',
      properties: { value: { description: 'What the code returned.' }, error: { type: 'string' } },
      required: [],
      additionalProperties: false,
    },
    readOnly: false,
    consequential: true,
    untrustedContent: true,
  },
};

/**
 * Lets an agent write JavaScript and run it in the page. It adds the command `flow.runCode`, a tool with
 * `withAgentTools()`, and lets `flow.setSettings` take code where a setting is a function.
 *
 * **The code can do everything the page can,** as the person who uses it: read what is on the page and call your server.
 * A text the agent reads can tell it what to write. `confirm` of `withAgentTools()` is asked before each run and gets
 * the code. It never runs on the server.
 *
 * A content security policy needs `'unsafe-eval'` for it, unless `compile` does without.
 *
 * @param options - how a function is made of the code
 *
 * @example
 * ```ts
 * provideWireloom(withAgentTools({ access: 'full', confirm: askTheUser }), withAgentCode());
 * ```
 */
export function withAgentCode({ compile = compileInPage }: AgentCodeOptions = {}): WireloomFeature {
  return {
    providers: [
      {
        provide: AGENT_CODE,
        useFactory: () => (isPlatformBrowser(inject(PLATFORM_ID)) ? compile : compileOnServer),
      },
      ...withCommands(runCode).providers,
    ],
  };
}
