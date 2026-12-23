import { graphCommands, patchCommand } from '../flow/commands';
import { FlowRuntime } from '../flow/store';
import { createFlowTools, type FlowToolsOptions } from '../tools/flow-tools';

export function flow(options: FlowToolsOptions = {}) {
  const runtime = new FlowRuntime({
    nodes: [
      { id: 'a', position: { x: 0, y: 0 }, data: { label: 'Start', secret: 1 } },
      { id: 'b', position: { x: 0, y: 100 }, data: { label: 'Review' } },
    ],
    edges: [{ id: 'ab', source: 'a', target: 'b' }],
  });
  const newId = (prefix: string) => runtime.newId(prefix, runtime.peek().nodes);
  const tools = createFlowTools(runtime, [...graphCommands(newId), patchCommand(newId)], options);
  return { runtime, tools };
}
