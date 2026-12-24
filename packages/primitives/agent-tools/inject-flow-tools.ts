import { injectFlowRuntime, type FlowTools } from '@wireloom/primitives';

/**
 * What an agent may do with the flow the caller is inside: the catalogue and `call()`.
 *
 * @throws when there is no flow around the caller, with the message of error 001
 */
export function injectFlowTools(): FlowTools {
  return injectFlowRuntime().tools;
}
