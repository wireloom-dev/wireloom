// What the stubs of WP-100 promise until it replaces them. WP-100 deletes this file.
import { runInInjectionContext } from '@angular/core';
import { FlowTransactions } from '../../contracts';
import { createFlowInjector, expectNotImplemented } from '../../testing-internal';
import { injectChangeInterceptor } from './index';

const connection = { source: 'a', target: 'b', sourceHandle: null, targetHandle: null };
const edge = { id: 'e', ...connection };

describe('stubs of the transactions', () => {
  it('refuses writes', () => {
    const injector = createFlowInjector();
    const transactions = injector.get(FlowTransactions);
    expect(transactions.isLive('a')).toBe(false);
    expect(transactions.openMeta()).toBeUndefined();
    transactions.guard({})();
    runInInjectionContext(injector, () => {
      injectChangeInterceptor((changes, next) => {
        next(changes);
      });
    });
    expectNotImplemented('WP-100', [
      () => {
        transactions.transact(() => undefined);
      },
      () => transactions.commit({}),
      () => transactions.begin({}),
      () => transactions.canConnect(connection),
      () => transactions.beforeConnect(connection),
      () => transactions.beforeReconnect(edge, edge),
      () => transactions.beforeDelete({ nodes: [], edges: [] }),
    ]);
  });
});
