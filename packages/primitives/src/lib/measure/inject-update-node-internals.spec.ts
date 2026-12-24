import { runInInjectionContext } from '@angular/core';
import { FlowMeasurer } from '../contracts';
import { createFlowInjector, provideFake } from '../testing-internal';
import { injectUpdateNodeInternals } from './index';

it('injectUpdateNodeInternals() asks for one node or several', () => {
  const asked: (readonly string[] | undefined)[] = [];
  const update = runInInjectionContext(
    createFlowInjector(provideFake(FlowMeasurer, { request: (ids) => asked.push(ids) })),
    injectUpdateNodeInternals,
  );
  update('a');
  update(['b', 'c']);
  expect(asked).toEqual([['a'], ['b', 'c']]);
});
