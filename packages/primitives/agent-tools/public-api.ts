/*
 * Public API of @wireloom/primitives/agent-tools.
 */
export { withAgentTools } from './with-agent-tools';
export { injectFlowTools } from './inject-flow-tools';
export {
  AGENT_TOOL_OPTIONS,
  type AgentProjection,
  type AgentToolOptions,
  type FlowToolCall,
} from './agent-tool-options';
// The rules for an edit of an agent. For `@wireloom/plugins/ag-ui` and not for applications: they may change at any time.
export { handleOf, type HandleSources, type UsableHandle } from './handle-of';
export { injectMoveOf } from './move-of';
