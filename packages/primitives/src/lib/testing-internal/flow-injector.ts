import { DestroyRef, Injector, type Provider } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideFeatures } from '../scope/feature-providers';

/**
 * The services of a flow without an element. A provider replaces the service of the library with
 * the same contract, so a test puts fakes next to the service it is about.
 *
 * @param overrides - what to replace, for example `provideFake(...)`
 */
export function createFlowInjector(...overrides: readonly Provider[]): Injector {
  const injector = Injector.create({
    providers: [provideFeatures(), ...overrides],
    parent: TestBed.inject(Injector),
    name: 'flow under test',
  });
  TestBed.inject(DestroyRef).onDestroy(() => {
    injector.destroy();
  });
  return injector;
}
