import { inject } from '@angular/core';
import { graphInputIssues, type FlowToolIssue } from '@wireloom/kernel';
import { EdgesState, NodesState } from '@wireloom/primitives';
import { AGENT_TOOL_OPTIONS } from './agent-tool-options';
import { injectDescribedTypes } from './element-type-issues';

/**
 * What the schema of a tool cannot say about the elements an agent sent. Runs in the injection context of the flow.
 *
 * @param input - the input of a command that adds or changes elements, already checked against its schema
 * @param isNew - whether the elements are new. A patch says it itself
 */
export function checkGraphInput(input: object, isNew: boolean): readonly FlowToolIssue[] {
  const [nodes, edges] = [inject(NodesState), inject(EdgesState)];
  return graphInputIssues(input, {
    access: inject(AGENT_TOOL_OPTIONS).access,
    isNew,
    types: injectDescribedTypes(),
    find: (kind, id) => (kind === 'nodes' ? nodes.node(id) : edges.edge(id)),
  });
}
