import { ElementRef, Injector, runInInjectionContext } from '@angular/core';
import { FLOW_BEHAVIORS, FLOW_OVERRIDES } from '../tokens';
import type { Unregister } from '../types';
import { injectExtensions } from '../utils/extensions';
import { noop } from '../utils/noop';
import { provideFeatures } from './feature-providers';

type OwnedInjector = Injector & { destroy(): void };

/**
 * The services of one flow, in an injector of their own. They are made when they are first needed
 * and end together.
 */
export class FlowScope {
  /** The injection context of the flow: gestures, commands and guards run in it. */
  readonly injector: Injector;
  /** The injection context of the behaviours. It ends with the flow, the services may outlive it in a provider. */
  private run: OwnedInjector | null = null;

  /**
   * Runs first when the flow ends, while every service still works: the input cancels its gestures,
   * and a cancelled gesture rolls back what it wrote.
   */
  beforeRelease: Unregister = noop;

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
   * @param element - the element of the flow
   * @returns whether it was free
   */
  claim(element: ElementRef): boolean {
    if (this.run) return false;
    this.run = Injector.create({
      providers: [{ provide: ElementRef, useValue: element }],
      parent: this.injector,
      name: 'wireloom flow run',
    });
    return true;
  }

  /**
   * Gives the scope back, so another flow can take it. What the behaviours started ends here; a
   * service with state of its own resets it in the `DestroyRef` of a behaviour.
   */
  release(): void {
    this.beforeRelease();
    this.beforeRelease = noop;
    this.run?.destroy();
    this.run = null;
  }

  /** Runs the behaviours of the features and of the application, for the flow that took the scope. */
  start(): void {
    if (!this.run) return;
    runInInjectionContext(this.run, () => {
      for (const behavior of injectExtensions(FLOW_BEHAVIORS)) behavior();
    });
  }

  /** Ends every service. */
  destroy(): void {
    this.release();
    (this.injector as OwnedInjector).destroy();
  }
}
