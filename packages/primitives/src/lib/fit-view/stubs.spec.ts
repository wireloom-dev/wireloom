// What the stubs of WP-160 promise until it replaces them. WP-160 deletes this file.
import { FitViewController } from '../contracts';
import { createFlowInjector, expectNotImplemented } from '../testing-internal';

describe('stubs of fit view', () => {
  it('fits nothing yet', () => {
    const controller = createFlowInjector().get(FitViewController);
    expect(controller.pending()).toBe(false);
    expectNotImplemented('WP-160', [() => controller.fitView()]);
  });
});
