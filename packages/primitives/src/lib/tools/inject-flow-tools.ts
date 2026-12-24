import { inject } from '@angular/core';
import { FlowTools } from '../contracts';

/** What an agent may do with the flow the caller is inside: the catalogue and `call()`. */
export function injectFlowTools(): FlowTools {
  return inject(FlowTools);
}
