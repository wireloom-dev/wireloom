// What the stubs of WP-100 promise until it replaces them. WP-100 deletes this file.
import { FlowDiagnostics } from '../contracts';
import { createFlowInjector, expectNotImplemented } from '../testing-internal';

describe('stubs of the diagnostics', () => {
  it('reports nothing yet', () => {
    const diagnostics = createFlowInjector().get(FlowDiagnostics);
    expectNotImplemented('WP-100', [
      () => {
        diagnostics.report('002', 'message');
      },
      () => {
        diagnostics.log('drag');
      },
    ]);
  });
});
