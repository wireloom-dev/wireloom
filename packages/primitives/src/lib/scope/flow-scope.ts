import { Injector, runInInjectionContext } from '@angular/core';
import { FLOW_BEHAVIORS, FLOW_OVERRIDES } from '../tokens';
import { injectExtensions } from '../utils/extensions';
import { provideFeatures } from './feature-providers';

/**
 * The services of one flow, in an injector of their own. They are made when they are first needed
 * and end together.
 */
export class FlowScope {
  /** The injection context of the flow: gestures, commands, guards and behaviours run in it. */
  readonly injector: Injector;
  private claimed = false;

  constructor(parent: Injector) {
    this.injector = Injector.create({
      providers: [provideFeatures(), ...parent.get(FLOW_OVERRIDES, [])],
      parent,
      name: 'wireloom flow',
    });
  }

  /**
   * Takes the scope for a flow.
   *
   * @returns whether it was free
   */
  claim(): boolean {
    if (this.claimed) return false;
    this.claimed = true;
    return true;
  }

  /** Gives the scope back, so another flow can take it. */
  release(): void {
    this.claimed = false;
  }

  /** Runs the behaviours of the features and of the application. */
  start(): void {
    runInInjectionContext(this.injector, () => {
      for (const behavior of injectExtensions(FLOW_BEHAVIORS)) behavior();
    });
  }

  /** Ends every service. */
  destroy(): void {
    (this.injector as Injector & { destroy(): void }).destroy();
  }
}
