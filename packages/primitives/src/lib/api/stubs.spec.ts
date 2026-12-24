// What the stubs of WP-170 promise until it replaces them. WP-170 deletes this file.
import { runInInjectionContext } from '@angular/core';
import { createFlowInjector, expectNotImplemented } from '../testing-internal';
import { FLOW_INSTANCE } from '../tokens';
import { edgesState, injectFlow, nodesState } from './index';

describe('stubs of the instance', () => {
  it('is injectable by its function', () => {
    const instance = {};
    const injector = createFlowInjector({ provide: FLOW_INSTANCE, useValue: instance });
    expect(runInInjectionContext(injector, () => injectFlow())).toBe(instance);
  });

  it('is not built yet', () => {
    expectNotImplemented('WP-170', [
      () => createFlowInjector().get(FLOW_INSTANCE),
      () => nodesState(),
      () => edgesState(),
    ]);
  });
});
