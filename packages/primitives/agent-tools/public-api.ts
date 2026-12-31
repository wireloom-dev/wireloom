/*
 * Public API of @wireloom/primitives/agent-tools.
 */
export { withAgentTools } from './with-agent-tools';
export { injectFlowTools } from './inject-flow-tools';
export {
  AGENT_CODE,
  AGENT_TOOL_OPTIONS,
  type AgentCode,
  type AgentFunction,
  type AgentFunctions,
  type AgentProjection,
  type AgentToolOptions,
  type AgentType,
  type AgentTypes,
  type CompileAgentCode,
  type FlowToolCall,
} from './agent-tool-options';
// The rules for an edit of an agent. For `@wireloom/plugins/ag-ui` and not for applications: they may change at any time.
export { handleOf, type HandleSources, type UsableHandle } from './handle-of';
export { injectMoveOf } from './move-of';
export { injectTypeIssues, type TypeIssues } from './element-type-issues';
