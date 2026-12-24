import type { Provider } from '@angular/core';
import { provideFlowScope } from './provide-flow-scope';

/**
 * The services of the flow in the template of a component, for the component itself: the flow takes them over.
 *
 * @example
 * ```ts
 * @Component({ imports: [Wireloom], providers: [provideFlow()], template: '<wire-loom [(nodes)]="nodes" />' })
 * class Editor {
 *   private readonly flow = injectFlow();
 * }
 * ```
 */
export function provideFlow(): Provider[] {
  return provideFlowScope({ adopt: false });
}
