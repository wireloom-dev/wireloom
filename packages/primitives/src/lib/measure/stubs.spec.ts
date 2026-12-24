// What the stubs of WP-105 promise until it replaces them. WP-105 deletes this file.
import { runInInjectionContext } from '@angular/core';
import { FlowMeasurer } from '../contracts';
import { createFlowInjector, expectNotImplemented, provideFake } from '../testing-internal';
import { injectUpdateNodeInternals } from './index';

describe('stubs of the measurer', () => {
  it('observes nothing', () => {
    const measurer = createFlowInjector().get(FlowMeasurer);
    measurer.observeNode('a', document.body)();
    measurer.observeContainer(document.body)();
    expect(measurer.containerRect()).toBeNull();
    expectNotImplemented('WP-105', [
      () => {
        measurer.request(['a']);
      },
      () => {
        measurer.flush();
      },
    ]);
  });

  it('asks for one node or several', () => {
    const asked: (readonly string[])[] = [];
    const update = runInInjectionContext(
      createFlowInjector(provideFake(FlowMeasurer, { request: (ids: readonly string[]) => asked.push(ids) })),
      injectUpdateNodeInternals,
    );
    update('a');
    update(['b', 'c']);
    expect(asked).toEqual([['a'], ['b', 'c']]);
  });
});
